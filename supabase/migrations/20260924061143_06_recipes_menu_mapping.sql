-- 06 recipes with versions, POS menu/option mapping, and `explode_menu`, the one function
-- that turns a sold menu (code + option codes + qty + sale time) into base-unit ingredients.
--
-- A recipe has versions; each version starts at `effective_from` (UTC) and lists
-- ingredients per dish in base units (entered in any usage unit, converted by to_base).
-- A sale uses the version effective at the sale time, so a late POS event still gets the
-- recipe it was cooked with (spec §2, §7). A version that has started is frozen: changes
-- are made by adding a new version (spec §3 audit trail).
--
-- Options (POS modifiers such as "ไข่ดาว") belong to a recipe and adjust the per-dish
-- ingredients in the order the POS sends them: add qty, remove an item, or replace one item
-- with another at the same quantity. Options are not versioned.
--
-- POS menu codes map to a recipe in pos_menus; a menu without a recipe (or an unknown code,
-- an option the recipe does not have, a sale before the first version) is `no_recipe`.

create type public.recipe_adjustment_type as enum ('add', 'remove', 'replace');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]*$'),
  name_th text not null check (btrim(name_th) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recipe_versions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id),
  version integer not null check (version > 0),
  effective_from timestamptz not null,
  change_reason text,
  created_by uuid references public.app_users (id),
  created_at timestamptz not null default now(),
  unique (recipe_id, version),
  unique (recipe_id, effective_from)
);
create index recipe_versions_created_by on public.recipe_versions (created_by);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_version_id uuid not null references public.recipe_versions (id) on delete cascade,
  item_id uuid not null references public.items (id),
  -- Per dish, in the item's base unit.
  qty numeric(18,4) not null check (qty > 0),
  -- What the admin typed, for display: "0.16 kg" is stored as qty 160 (g).
  entered_qty numeric(18,4) not null check (entered_qty > 0),
  entered_unit text not null,
  unique (recipe_version_id, item_id)
);
create index recipe_ingredients_item_id on public.recipe_ingredients (item_id);

create table public.recipe_options (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id),
  -- Exactly as the POS sends it; the same code may exist on several recipes (OPT-EGG).
  pos_option_code text not null check (btrim(pos_option_code) = pos_option_code and pos_option_code <> ''),
  name_th text not null check (btrim(name_th) <> ''),
  price_thb numeric(18,4) not null default 0 check (price_thb >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, pos_option_code)
);

create table public.recipe_option_adjustments (
  id uuid primary key default gen_random_uuid(),
  recipe_option_id uuid not null references public.recipe_options (id) on delete cascade,
  position integer not null check (position > 0),
  type public.recipe_adjustment_type not null,
  -- add/remove: the item; replace: the item replaced.
  item_id uuid not null references public.items (id),
  -- replace only: the item used instead, at the replaced item's quantity.
  replace_item_id uuid references public.items (id),
  -- add only: per dish in base units, and what was typed.
  qty numeric(18,4) check (qty > 0),
  entered_qty numeric(18,4) check (entered_qty > 0),
  entered_unit text,
  unique (recipe_option_id, position),
  check (case type
    when 'add' then qty is not null and entered_qty is not null and entered_unit is not null and replace_item_id is null
    when 'remove' then qty is null and replace_item_id is null
    when 'replace' then qty is null and replace_item_id is not null and replace_item_id <> item_id
  end)
);
create index recipe_option_adjustments_item_id on public.recipe_option_adjustments (item_id);
create index recipe_option_adjustments_replace_item_id on public.recipe_option_adjustments (replace_item_id);

create table public.pos_menus (
  id uuid primary key default gen_random_uuid(),
  pos_menu_code text not null unique check (btrim(pos_menu_code) = pos_menu_code and pos_menu_code <> ''),
  name_th text not null check (btrim(name_th) <> ''),
  -- Null when the POS price is not known yet (a code first seen from the POS).
  price_thb numeric(18,4) check (price_thb >= 0),
  -- Null means unmapped: sales of this menu go to the exception queue as no_recipe.
  recipe_id uuid references public.recipes (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pos_menus_recipe_id on public.pos_menus (recipe_id);
create index pos_menus_unmapped on public.pos_menus (pos_menu_code) where recipe_id is null;

-- ---------------------------------------------------------------------------
-- Reads: recipes and menus are master data every signed-in user may read; writes go
-- through the admin-only command functions below.
-- ---------------------------------------------------------------------------

revoke all on public.recipes, public.recipe_versions, public.recipe_ingredients, public.recipe_options,
  public.recipe_option_adjustments, public.pos_menus from anon, authenticated;
grant select on public.recipes, public.recipe_versions, public.recipe_ingredients, public.recipe_options,
  public.recipe_option_adjustments, public.pos_menus to authenticated;

alter table public.recipes enable row level security;
alter table public.recipe_versions enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_options enable row level security;
alter table public.recipe_option_adjustments enable row level security;
alter table public.pos_menus enable row level security;

create policy recipes_select on public.recipes for select to authenticated using (true);
create policy recipe_versions_select on public.recipe_versions for select to authenticated using (true);
create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated using (true);
create policy recipe_options_select on public.recipe_options for select to authenticated using (true);
create policy recipe_option_adjustments_select on public.recipe_option_adjustments for select to authenticated using (true);
create policy pos_menus_select on public.pos_menus for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- A started version is frozen, whoever writes (commands check first; this trigger is the
-- backstop, and it fires for the table owner too).
-- ---------------------------------------------------------------------------

create function app.guard_recipe_version() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_started boolean;
begin
  if tg_table_name = 'recipe_versions' then
    v_started := old.effective_from <= app.now();
  else
    select v.effective_from <= app.now() into v_started
      from public.recipe_versions v where v.id = old.recipe_version_id;
  end if;
  if coalesce(v_started, false) then
    raise exception 'recipe_version_locked' using errcode = 'P0001';
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
revoke all on function app.guard_recipe_version() from public, anon, authenticated;

create trigger recipe_versions_frozen before update or delete on public.recipe_versions
  for each row execute function app.guard_recipe_version();
create trigger recipe_ingredients_frozen before update or delete on public.recipe_ingredients
  for each row execute function app.guard_recipe_version();

-- ---------------------------------------------------------------------------
-- explode_menu
-- ---------------------------------------------------------------------------

-- Base-unit ingredients for `p_qty` of POS menu `p_menu_code` sold at `p_at` (default
-- app.now()) with options `p_option_codes`, applied in array order. One row per item, qty
-- rounded to 4 decimals; every row carries the recipe version used. Raises `no_recipe` for an
-- unmapped or unknown menu, an option the recipe does not have, or a time before its first
-- version, and `invalid_input` for a missing menu code or a qty that is not positive.
create function public.explode_menu(
  p_menu_code text,
  p_option_codes text[] default '{}',
  p_qty numeric default 1,
  p_at timestamptz default null
) returns table (
  recipe_id uuid,
  recipe_code text,
  recipe_version_id uuid,
  version integer,
  item_id uuid,
  item_code text,
  base_unit public.base_unit,
  qty numeric
)
language plpgsql stable set search_path = ''
as $$
#variable_conflict use_column
declare
  v_at timestamptz := coalesce(p_at, app.now());
  v_recipe_id uuid;
  v_recipe_code text;
  v_version_id uuid;
  v_version integer;
  v_option_id uuid;
  v_code text;
  v_per_dish jsonb := '{}';
  v_key text;
  a record;
begin
  if p_menu_code is null or p_qty is null or p_qty <= 0 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select r.id, r.code into v_recipe_id, v_recipe_code
    from public.pos_menus m join public.recipes r on r.id = m.recipe_id
   where m.pos_menu_code = p_menu_code;
  if not found then
    raise exception 'no_recipe' using errcode = 'P0001', hint = 'menu ' || p_menu_code || ' has no recipe';
  end if;

  select v.id, v.version into v_version_id, v_version
    from public.recipe_versions v
   where v.recipe_id = v_recipe_id and v.effective_from <= v_at
   order by v.effective_from desc limit 1;
  if not found then
    raise exception 'no_recipe' using errcode = 'P0001',
      hint = 'recipe ' || v_recipe_code || ' has no version effective at ' || v_at;
  end if;

  select jsonb_object_agg(g.item_id::text, g.qty) into v_per_dish
    from public.recipe_ingredients g where g.recipe_version_id = v_version_id;
  v_per_dish := coalesce(v_per_dish, '{}');

  foreach v_code in array coalesce(p_option_codes, '{}') loop
    select o.id into v_option_id
      from public.recipe_options o where o.recipe_id = v_recipe_id and o.pos_option_code = v_code;
    if not found then
      raise exception 'no_recipe' using errcode = 'P0001',
        hint = 'option ' || coalesce(v_code, 'null') || ' is not configured for menu ' || p_menu_code;
    end if;
    for a in
      select x.type, x.item_id, x.replace_item_id, x.qty
        from public.recipe_option_adjustments x where x.recipe_option_id = v_option_id order by x.position
    loop
      v_key := a.item_id::text;
      if a.type = 'add' then
        v_per_dish := v_per_dish || jsonb_build_object(v_key, coalesce((v_per_dish ->> v_key)::numeric, 0) + a.qty);
      elsif a.type = 'remove' then
        v_per_dish := v_per_dish - v_key;
      elsif v_per_dish ? v_key then
        v_per_dish := (v_per_dish - v_key) || jsonb_build_object(a.replace_item_id::text,
          coalesce((v_per_dish ->> a.replace_item_id::text)::numeric, 0) + (v_per_dish ->> v_key)::numeric);
      end if;
    end loop;
  end loop;

  return query
    select v_recipe_id, v_recipe_code, v_version_id, v_version, i.id, i.code, i.base_unit,
           round(e.value::numeric * p_qty, 4)
      from jsonb_each_text(v_per_dish) e join public.items i on i.id = e.key::uuid
     where round(e.value::numeric * p_qty, 4) > 0
     order by i.code;
end $$;

revoke all on function public.explode_menu(text, text[], numeric, timestamptz) from public, anon;
grant execute on function public.explode_menu(text, text[], numeric, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers for commands
-- ---------------------------------------------------------------------------

create function app.item_id_by_code(p_code text) returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.items where code = p_code;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'item ' || coalesce(p_code, 'null');
  end if;
  return v_id;
end $$;

create function app.recipe_version_json(p_version_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
           'version', v.version, 'effective_from', v.effective_from, 'change_reason', v.change_reason,
           'ingredients', coalesce((
             select jsonb_agg(jsonb_build_object('item', i.code, 'qty', g.qty,
                                                 'entered_qty', g.entered_qty, 'entered_unit', g.entered_unit)
                              order by i.code)
               from public.recipe_ingredients g join public.items i on i.id = g.item_id
              where g.recipe_version_id = v.id), '[]'::jsonb))
    from public.recipe_versions v where v.id = p_version_id
$$;

create function app.recipe_option_json(p_option_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
           'pos_option_code', o.pos_option_code, 'name_th', o.name_th, 'price_thb', o.price_thb,
           'adjustments', coalesce((
             select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                      'type', a.type, 'item', i.code, 'to', t.code, 'qty', a.qty,
                      'entered_qty', a.entered_qty, 'entered_unit', a.entered_unit)) order by a.position)
               from public.recipe_option_adjustments a join public.items i on i.id = a.item_id
               left join public.items t on t.id = a.replace_item_id
              where a.recipe_option_id = o.id), '[]'::jsonb))
    from public.recipe_options o where o.id = p_option_id
$$;

create function app.pos_menu_json(p_code text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('pos_menu_code', m.pos_menu_code, 'name_th', m.name_th, 'price_thb', m.price_thb,
                            'recipe_code', r.code)
    from public.pos_menus m left join public.recipes r on r.id = m.recipe_id where m.pos_menu_code = p_code
$$;

-- Replace a version's ingredients from `[{item: <item code>, qty, unit?}]` (unit defaults to
-- the base unit; any of the item's usage units converts through to_base).
create function app.write_recipe_ingredients(p_version_id uuid, p_ingredients jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  g record;
  v_item_id uuid;
  v_base text;
  v_unit text;
begin
  if p_ingredients is null or jsonb_typeof(p_ingredients) <> 'array' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_ingredients) = 0 then
    raise exception 'empty_recipe' using errcode = 'P0001';
  end if;
  delete from public.recipe_ingredients where recipe_version_id = p_version_id;
  for g in select e.value as v from jsonb_array_elements(p_ingredients) e loop
    if jsonb_typeof(g.v) <> 'object' or jsonb_typeof(g.v -> 'qty') is distinct from 'number'
       or (g.v ->> 'qty')::numeric <= 0 then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    v_item_id := app.item_id_by_code(g.v ->> 'item');
    select i.base_unit::text into v_base from public.items i where i.id = v_item_id;
    v_unit := coalesce(nullif(btrim(g.v ->> 'unit'), ''), v_base);
    if exists (select 1 from public.recipe_ingredients x where x.recipe_version_id = p_version_id and x.item_id = v_item_id) then
      raise exception 'duplicate_ingredient' using errcode = 'P0001', hint = g.v ->> 'item';
    end if;
    insert into public.recipe_ingredients (recipe_version_id, item_id, qty, entered_qty, entered_unit)
    values (p_version_id, v_item_id, public.to_base(v_item_id, (g.v ->> 'qty')::numeric, v_unit),
            (g.v ->> 'qty')::numeric, v_unit);
  end loop;
end $$;

-- Versions of a recipe stay in time order: after every lower version, before every higher one.
create function app.check_effective_from(p_recipe_id uuid, p_version integer, p_at timestamptz) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_at < app.now() then
    raise exception 'effective_from_in_past' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.recipe_versions v
              where v.recipe_id = p_recipe_id and v.version <> p_version
                and ((v.version < p_version and v.effective_from >= p_at)
                  or (v.version > p_version and v.effective_from <= p_at))) then
    raise exception 'effective_from_out_of_order' using errcode = 'P0001';
  end if;
end $$;

revoke all on function
  app.item_id_by_code(text), app.recipe_version_json(uuid), app.recipe_option_json(uuid), app.pos_menu_json(text),
  app.write_recipe_ingredients(uuid, jsonb), app.check_effective_from(uuid, integer, timestamptz)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Commands (admin only, audited on entity 'recipe' / 'pos_menu' with the code as entity_id).
-- Changing or removing an existing record needs a reason (`reason_required`), spec §3.
-- ---------------------------------------------------------------------------

create function public.create_recipe(p_code text, p_name_th text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := upper(btrim(p_code));
  v_id uuid;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  if v_code is null or v_code !~ '^[A-Z0-9][A-Z0-9-]*$' or nullif(btrim(p_name_th), '') is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.recipes where code = v_code) then
    raise exception 'duplicate_code' using errcode = 'P0001', hint = v_code;
  end if;
  insert into public.recipes (code, name_th, created_at, updated_at)
  values (v_code, btrim(p_name_th), app.now(), app.now())
  returning id into v_id;
  perform app.audit('create', 'recipe', v_code, null, null, jsonb_build_object('code', v_code, 'name_th', btrim(p_name_th)));
  return v_id;
end $$;

create function public.update_recipe(p_recipe_id uuid, p_name_th text, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text;
  v_name text;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code, name_th into v_code, v_name from public.recipes where id = p_recipe_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_name_th), '') is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  update public.recipes set name_th = btrim(p_name_th), updated_at = app.now() where id = p_recipe_id;
  perform app.audit('update', 'recipe', v_code, nullif(btrim(p_reason), ''),
                    jsonb_build_object('name_th', v_name), jsonb_build_object('name_th', btrim(p_name_th)));
end $$;

-- A new version starting at `p_effective_from` (default now; never in the past, always after
-- the latest version). Every version after the first needs a change reason.
create function public.create_recipe_version(
  p_recipe_id uuid,
  p_effective_from timestamptz,
  p_ingredients jsonb,
  p_change_reason text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text;
  v_version integer;
  v_at timestamptz := coalesce(p_effective_from, app.now());
  v_reason text := nullif(btrim(p_change_reason), '');
  v_id uuid;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code into v_code from public.recipes where id = p_recipe_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from public.recipe_versions where recipe_id = p_recipe_id;
  if v_version > 1 and v_reason is null then
    raise exception 'change_reason_required' using errcode = 'P0001';
  end if;
  perform app.check_effective_from(p_recipe_id, v_version, v_at);

  insert into public.recipe_versions (recipe_id, version, effective_from, change_reason, created_by, created_at)
  values (p_recipe_id, v_version, v_at, v_reason, auth.uid(), app.now())
  returning id into v_id;
  perform app.write_recipe_ingredients(v_id, p_ingredients);
  update public.recipes set updated_at = app.now() where id = p_recipe_id;

  perform app.audit('create_version', 'recipe', v_code, v_reason, null, app.recipe_version_json(v_id));
  return v_id;
end $$;

-- Change a version that has not started yet (start time, ingredients, reason).
create function public.update_recipe_version(
  p_version_id uuid,
  p_effective_from timestamptz,
  p_ingredients jsonb,
  p_change_reason text default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v record;
  v_code text;
  v_reason text;
  v_before jsonb;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select x.* into v from public.recipe_versions x where x.id = p_version_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select code into v_code from public.recipes where id = v.recipe_id for update;
  if v.effective_from <= app.now() then
    raise exception 'recipe_version_locked' using errcode = 'P0001';
  end if;
  v_reason := coalesce(nullif(btrim(p_change_reason), ''), v.change_reason);
  if v.version > 1 and v_reason is null then
    raise exception 'change_reason_required' using errcode = 'P0001';
  end if;
  if p_effective_from is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform app.check_effective_from(v.recipe_id, v.version, p_effective_from);

  v_before := app.recipe_version_json(p_version_id);
  update public.recipe_versions set effective_from = p_effective_from, change_reason = v_reason where id = p_version_id;
  perform app.write_recipe_ingredients(p_version_id, p_ingredients);
  update public.recipes set updated_at = app.now() where id = v.recipe_id;

  perform app.audit('update_version', 'recipe', v_code, nullif(btrim(p_change_reason), ''), v_before,
                    app.recipe_version_json(p_version_id));
end $$;

-- Add or replace an option of a recipe with its adjustments, in order:
-- `[{type:'add', item, qty, unit?} | {type:'remove', item} | {type:'replace', from, to}]`.
create function public.save_recipe_option(
  p_recipe_id uuid,
  p_pos_option_code text,
  p_name_th text,
  p_price_thb numeric,
  p_adjustments jsonb,
  p_reason text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text;
  v_option text := btrim(p_pos_option_code);
  v_id uuid;
  v_before jsonb;
  a record;
  v_item uuid;
  v_to uuid;
  v_unit text;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select code into v_code from public.recipes where id = p_recipe_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if nullif(v_option, '') is null or nullif(btrim(p_name_th), '') is null or coalesce(p_price_thb, 0) < 0 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if p_adjustments is null or jsonb_typeof(p_adjustments) <> 'array' or jsonb_array_length(p_adjustments) = 0 then
    raise exception 'invalid_adjustment' using errcode = 'P0001';
  end if;

  select id into v_id from public.recipe_options where recipe_id = p_recipe_id and pos_option_code = v_option;
  -- Options are not versioned: editing one changes every later sale, so it needs a reason.
  if v_id is not null and nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  v_before := case when v_id is not null then app.recipe_option_json(v_id) end;
  insert into public.recipe_options (recipe_id, pos_option_code, name_th, price_thb, created_at, updated_at)
  values (p_recipe_id, v_option, btrim(p_name_th), coalesce(p_price_thb, 0), app.now(), app.now())
  on conflict (recipe_id, pos_option_code) do update
    set name_th = excluded.name_th, price_thb = excluded.price_thb, updated_at = excluded.updated_at
  returning id into v_id;
  delete from public.recipe_option_adjustments where recipe_option_id = v_id;

  for a in select e.value as v, e.ordinality::integer as pos from jsonb_array_elements(p_adjustments) with ordinality e loop
    if jsonb_typeof(a.v) <> 'object' then
      raise exception 'invalid_adjustment' using errcode = 'P0001';
    end if;
    case a.v ->> 'type'
      when 'add' then
        if jsonb_typeof(a.v -> 'qty') is distinct from 'number' or (a.v ->> 'qty')::numeric <= 0 then
          raise exception 'invalid_adjustment' using errcode = 'P0001';
        end if;
        v_item := app.item_id_by_code(a.v ->> 'item');
        select coalesce(nullif(btrim(a.v ->> 'unit'), ''), i.base_unit::text) into v_unit from public.items i where i.id = v_item;
        insert into public.recipe_option_adjustments (recipe_option_id, position, type, item_id, qty, entered_qty, entered_unit)
        values (v_id, a.pos, 'add', v_item, public.to_base(v_item, (a.v ->> 'qty')::numeric, v_unit),
                (a.v ->> 'qty')::numeric, v_unit);
      when 'remove' then
        v_item := app.item_id_by_code(a.v ->> 'item');
        insert into public.recipe_option_adjustments (recipe_option_id, position, type, item_id)
        values (v_id, a.pos, 'remove', v_item);
      when 'replace' then
        if a.v ->> 'from' is null or a.v ->> 'to' is null or a.v ->> 'from' = a.v ->> 'to' then
          raise exception 'invalid_adjustment' using errcode = 'P0001';
        end if;
        v_item := app.item_id_by_code(a.v ->> 'from');
        v_to := app.item_id_by_code(a.v ->> 'to');
        insert into public.recipe_option_adjustments (recipe_option_id, position, type, item_id, replace_item_id)
        values (v_id, a.pos, 'replace', v_item, v_to);
      else
        raise exception 'invalid_adjustment' using errcode = 'P0001';
    end case;
  end loop;
  update public.recipes set updated_at = app.now() where id = p_recipe_id;

  perform app.audit('save_option', 'recipe', v_code, nullif(btrim(p_reason), ''), v_before, app.recipe_option_json(v_id));
  return v_id;
end $$;

create function public.delete_recipe_option(p_option_id uuid, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_recipe_id uuid;
  v_code text;
  v_before jsonb;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select recipe_id into v_recipe_id from public.recipe_options where id = p_option_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select code into v_code from public.recipes where id = v_recipe_id for update;
  v_before := app.recipe_option_json(p_option_id);
  delete from public.recipe_options where id = p_option_id;
  update public.recipes set updated_at = app.now() where id = v_recipe_id;
  perform app.audit('delete_option', 'recipe', v_code, nullif(btrim(p_reason), ''), v_before, null);
end $$;

-- Create or edit a POS menu (code exactly as the POS sends it). Editing an existing menu needs a reason.
create function public.save_pos_menu(
  p_pos_menu_code text,
  p_name_th text,
  p_price_thb numeric,
  p_recipe_id uuid,
  p_reason text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := btrim(p_pos_menu_code);
  v_before jsonb;
  v_id uuid;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  if nullif(v_code, '') is null or nullif(btrim(p_name_th), '') is null or p_price_thb < 0 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if p_recipe_id is not null and not exists (select 1 from public.recipes where id = p_recipe_id) then
    raise exception 'not_found' using errcode = 'P0001', hint = 'recipe';
  end if;
  v_before := app.pos_menu_json(v_code);
  if v_before is not null and nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  insert into public.pos_menus (pos_menu_code, name_th, price_thb, recipe_id, created_at, updated_at)
  values (v_code, btrim(p_name_th), p_price_thb, p_recipe_id, app.now(), app.now())
  on conflict (pos_menu_code) do update
    set name_th = excluded.name_th, price_thb = excluded.price_thb, recipe_id = excluded.recipe_id,
        updated_at = excluded.updated_at
  returning id into v_id;
  perform app.audit('save', 'pos_menu', v_code, nullif(btrim(p_reason), ''), v_before, app.pos_menu_json(v_code));
  return v_id;
end $$;

-- Map a POS menu code to a recipe (null unmaps it). A code not seen before is created with
-- the code as its name, so a menu first met in the exception queue can be fixed in one step.
create function public.map_menu(p_pos_menu_code text, p_recipe_id uuid, p_reason text default null) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := btrim(p_pos_menu_code);
  v_before jsonb;
  v_id uuid;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  if nullif(v_code, '') is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if p_recipe_id is not null and not exists (select 1 from public.recipes where id = p_recipe_id) then
    raise exception 'not_found' using errcode = 'P0001', hint = 'recipe';
  end if;
  v_before := app.pos_menu_json(v_code);
  -- Changing or removing a menu's recipe needs a reason; giving an unmapped menu its first
  -- recipe does not (that is how a menu from the exception queue gets fixed).
  if exists (select 1 from public.pos_menus where pos_menu_code = v_code and recipe_id is not null)
     and nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  insert into public.pos_menus (pos_menu_code, name_th, recipe_id, created_at, updated_at)
  values (v_code, v_code, p_recipe_id, app.now(), app.now())
  on conflict (pos_menu_code) do update set recipe_id = excluded.recipe_id, updated_at = excluded.updated_at
  returning id into v_id;
  perform app.audit('map', 'pos_menu', v_code, nullif(btrim(p_reason), ''), v_before, app.pos_menu_json(v_code));
  return v_id;
end $$;

revoke all on function
  public.create_recipe(text, text),
  public.update_recipe(uuid, text, text),
  public.create_recipe_version(uuid, timestamptz, jsonb, text),
  public.update_recipe_version(uuid, timestamptz, jsonb, text),
  public.save_recipe_option(uuid, text, text, numeric, jsonb, text),
  public.delete_recipe_option(uuid, text),
  public.save_pos_menu(text, text, numeric, uuid, text),
  public.map_menu(text, uuid, text)
from public, anon;
grant execute on function
  public.create_recipe(text, text),
  public.update_recipe(uuid, text, text),
  public.create_recipe_version(uuid, timestamptz, jsonb, text),
  public.update_recipe_version(uuid, timestamptz, jsonb, text),
  public.save_recipe_option(uuid, text, text, numeric, jsonb, text),
  public.delete_recipe_option(uuid, text),
  public.save_pos_menu(text, text, numeric, uuid, text),
  public.map_menu(text, uuid, text)
to authenticated;
