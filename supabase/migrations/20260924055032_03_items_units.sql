-- 03 items and unit conversions: the ingredient master, its purchase/usage units, and
-- `to_base(item, qty, unit)`, the one conversion every later ticket uses.
--
-- Every quantity in the system is stored in the item's base unit (g / ml / pc). A unit
-- conversion says how many base units one purchase/usage unit holds ("ลัง 12 ขวด" = 8400 ml
-- for fish sauce). The base unit itself always converts at 1 and is not stored as a row.
-- src/lib/units.ts mirrors `to_base` exactly for the UI; tests/db/03-items-units.test.ts
-- proves they agree.

create type public.base_unit as enum ('g', 'ml', 'pc');
create type public.lot_policy as enum ('FEFO', 'FIFO');
create type public.storage_type as enum ('cold', 'frozen', 'dry');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.items (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]*$'),
  name_th text not null check (btrim(name_th) <> ''),
  category text not null check (btrim(category) <> ''),
  -- Fixed at creation: lots, ledger and recipes are all expressed in it.
  base_unit public.base_unit not null,
  -- Default per spec §11.1 assumption: FEFO for perishables, FIFO otherwise; configurable per item.
  lot_policy public.lot_policy not null,
  storage public.storage_type not null,
  shelf_life_days integer not null check (shelf_life_days > 0),
  -- Reorder points in base units, one for the central warehouse and one applied to each branch.
  reorder_point_central numeric(18,4) not null default 0 check (reorder_point_central >= 0),
  reorder_point_branch numeric(18,4) not null default 0 check (reorder_point_branch >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_category on public.items (category);

create table public.item_units (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  -- Display label and lookup key, e.g. "kg", "แผง", "ลัง 12 ขวด". Unique per item, never a base-unit code.
  unit text not null check (btrim(unit) = unit and unit <> '' and unit not in ('g', 'ml', 'pc')),
  -- Base units in one of this unit.
  to_base numeric(18,4) not null check (to_base > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, unit)
);
-- The unique (item_id, unit) index also serves the item_id foreign key.

-- ---------------------------------------------------------------------------
-- Reads: every signed-in user may read the item master; writes go through the
-- admin-only command functions below.
-- ---------------------------------------------------------------------------

revoke all on public.items, public.item_units from anon, authenticated;
grant select on public.items, public.item_units to authenticated;

alter table public.items enable row level security;
alter table public.item_units enable row level security;

create policy items_select on public.items for select to authenticated using (true);
create policy item_units_select on public.item_units for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Conversion
-- ---------------------------------------------------------------------------

-- Quantity in the item's base unit. `p_unit` is the base-unit code itself (factor 1) or one
-- of the item's unit labels. An unknown unit raises `unknown_unit` rather than returning 0,
-- so a bad conversion can never silently deduct nothing (spec §7). Result is rounded to
-- 4 decimals, the precision every stored quantity has.
create function public.to_base(p_item_id uuid, p_qty numeric, p_unit text) returns numeric
language plpgsql stable set search_path = ''
as $$
declare
  v_base public.base_unit;
  v_factor numeric;
begin
  if p_qty is null or p_unit is null then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'qty and unit are required';
  end if;
  select i.base_unit into v_base from public.items i where i.id = p_item_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'item ' || coalesce(p_item_id::text, 'null');
  end if;
  if p_unit = v_base::text then
    v_factor := 1;
  else
    select u.to_base into v_factor from public.item_units u where u.item_id = p_item_id and u.unit = p_unit;
    if not found then
      raise exception 'unknown_unit' using errcode = 'P0001', hint = 'unit "' || p_unit || '" is not configured for item ' || p_item_id;
    end if;
  end if;
  return round(p_qty * v_factor, 4);
end $$;

-- Schema-scoped default privileges cannot remove the global PUBLIC execute grant, so every
-- function here revokes it explicitly before granting the roles that may call it.
revoke all on function public.to_base(uuid, numeric, text) from public, anon;
grant execute on function public.to_base(uuid, numeric, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Commands (admin only, audited)
-- ---------------------------------------------------------------------------

create function app.item_json(p_item_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(i) - 'created_at' - 'updated_at'
         || jsonb_build_object('units', coalesce(
              (select jsonb_agg(jsonb_build_object('unit', u.unit, 'to_base', u.to_base) order by u.to_base, u.unit)
                 from public.item_units u where u.item_id = i.id), '[]'::jsonb))
    from public.items i where i.id = p_item_id
$$;
revoke all on function app.item_json(uuid) from public, anon, authenticated;

create function public.create_item(
  p_code text,
  p_name_th text,
  p_category text,
  p_base_unit public.base_unit,
  p_lot_policy public.lot_policy,
  p_storage public.storage_type,
  p_shelf_life_days integer,
  p_reorder_point_central numeric,
  p_reorder_point_branch numeric
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_code text := upper(btrim(p_code));
begin
  perform app.require_role(array['admin']::public.app_role[]);
  if v_code is null or v_code !~ '^[A-Z0-9][A-Z0-9-]*$'
     or nullif(btrim(p_name_th), '') is null or nullif(btrim(p_category), '') is null
     or p_base_unit is null or p_lot_policy is null or p_storage is null
     or p_shelf_life_days is null or p_shelf_life_days <= 0
     or coalesce(p_reorder_point_central, 0) < 0 or coalesce(p_reorder_point_branch, 0) < 0 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.items where code = v_code) then
    raise exception 'duplicate_code' using errcode = 'P0001', hint = v_code;
  end if;

  insert into public.items (code, name_th, category, base_unit, lot_policy, storage, shelf_life_days,
                            reorder_point_central, reorder_point_branch, created_at, updated_at)
  values (v_code, btrim(p_name_th), btrim(p_category), p_base_unit, p_lot_policy, p_storage, p_shelf_life_days,
          coalesce(p_reorder_point_central, 0), coalesce(p_reorder_point_branch, 0), app.now(), app.now())
  returning id into v_id;

  perform app.audit('create', 'item', v_code, null, null, app.item_json(v_id));
  return v_id;
end $$;

-- Everything except the code and base unit, which are fixed once the item exists.
create function public.update_item(
  p_item_id uuid,
  p_name_th text,
  p_category text,
  p_lot_policy public.lot_policy,
  p_storage public.storage_type,
  p_shelf_life_days integer,
  p_reorder_point_central numeric,
  p_reorder_point_branch numeric,
  p_is_active boolean,
  p_reason text default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
  v_code text;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code into v_code from public.items where id = p_item_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_name_th), '') is null or nullif(btrim(p_category), '') is null
     or p_lot_policy is null or p_storage is null or p_is_active is null
     or p_shelf_life_days is null or p_shelf_life_days <= 0
     or coalesce(p_reorder_point_central, 0) < 0 or coalesce(p_reorder_point_branch, 0) < 0 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  v_before := app.item_json(p_item_id);
  update public.items set
    name_th = btrim(p_name_th),
    category = btrim(p_category),
    lot_policy = p_lot_policy,
    storage = p_storage,
    shelf_life_days = p_shelf_life_days,
    reorder_point_central = coalesce(p_reorder_point_central, 0),
    reorder_point_branch = coalesce(p_reorder_point_branch, 0),
    is_active = p_is_active,
    updated_at = app.now()
  where id = p_item_id;

  perform app.audit('update', 'item', v_code, nullif(btrim(p_reason), ''), v_before, app.item_json(p_item_id));
end $$;

-- Add a unit, or change the factor of an existing one.
create function public.save_item_unit(p_item_id uuid, p_unit text, p_to_base numeric, p_reason text default null)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
  v_code text;
  v_unit text := btrim(p_unit);
  v_id uuid;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code into v_code from public.items where id = p_item_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if nullif(v_unit, '') is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if v_unit in ('g', 'ml', 'pc') then
    raise exception 'unit_is_base' using errcode = 'P0001', hint = v_unit;
  end if;
  if p_to_base is null or p_to_base <= 0 then
    raise exception 'invalid_conversion' using errcode = 'P0001';
  end if;

  v_before := app.item_json(p_item_id);
  insert into public.item_units (item_id, unit, to_base, created_at, updated_at)
  values (p_item_id, v_unit, p_to_base, app.now(), app.now())
  on conflict (item_id, unit) do update set to_base = excluded.to_base, updated_at = excluded.updated_at
  returning id into v_id;
  update public.items set updated_at = app.now() where id = p_item_id;

  perform app.audit('save_unit', 'item', v_code, nullif(btrim(p_reason), ''), v_before, app.item_json(p_item_id));
  return v_id;
end $$;

create function public.delete_item_unit(p_item_id uuid, p_unit text, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
  v_code text;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code into v_code from public.items where id = p_item_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_before := app.item_json(p_item_id);
  delete from public.item_units where item_id = p_item_id and unit = p_unit;
  if not found then
    raise exception 'unknown_unit' using errcode = 'P0001', hint = coalesce(p_unit, 'null');
  end if;
  update public.items set updated_at = app.now() where id = p_item_id;

  perform app.audit('delete_unit', 'item', v_code, nullif(btrim(p_reason), ''), v_before, app.item_json(p_item_id));
end $$;

revoke all on function
  public.create_item(text, text, text, public.base_unit, public.lot_policy, public.storage_type, integer, numeric, numeric),
  public.update_item(uuid, text, text, public.lot_policy, public.storage_type, integer, numeric, numeric, boolean, text),
  public.save_item_unit(uuid, text, numeric, text),
  public.delete_item_unit(uuid, text, text)
from public, anon;
grant execute on function
  public.create_item(text, text, text, public.base_unit, public.lot_policy, public.storage_type, integer, numeric, numeric),
  public.update_item(uuid, text, text, public.lot_policy, public.storage_type, integer, numeric, numeric, boolean, text),
  public.save_item_unit(uuid, text, numeric, text),
  public.delete_item_unit(uuid, text, text)
to authenticated;
