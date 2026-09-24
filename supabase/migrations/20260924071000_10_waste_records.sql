-- 10 waste: waste records per lot (spec §4.7, §5 "ของเสีย", §6 "ของเสียคิดจากปริมาณที่บันทึกและต้นทุนของล็อต").
--
-- A waste record takes a quantity out of one chosen lot with a `waste` movement and keeps why
-- (waste_type + reason), optional evidence, and the value at the lot's unit cost. The record
-- is the movement's source document: stock_movements.source_type = 'waste_record',
-- source_id = waste_records.code.
--
--   public.record_waste       the command behind the "บันทึกของเสีย" screen (idempotent)
--   app.write_waste           internal: one waste record + movement against a known lot
--   app.record_waste_lines    internal: several lots at once, all or nothing (ticket 13 uses it
--                             to write off refunded cooked food against the lots the sale used)
--
-- Unlike the picker, waste is recorded against the lot the user chose, expired lots included:
-- writing off expired stock is the main reason to record waste.

create type public.waste_type as enum ('expired', 'damaged', 'spoiled', 'prep_loss', 'customer_return', 'other');

create table public.waste_records (
  id uuid primary key default gen_random_uuid(),
  -- W-YYMM-NNN, per Bangkok month (app.next_waste_code).
  code text not null unique,
  -- site/location/item are the lot's, denormalised so RLS and reports filter without a join.
  site_id uuid not null references public.sites (id),
  location_id uuid not null references public.locations (id),
  item_id uuid not null references public.items (id),
  lot_id uuid not null references public.lots (id),
  waste_type public.waste_type not null,
  reason text not null check (btrim(reason) <> ''),
  -- Base units; the quantity as the user typed it is kept alongside for display.
  qty numeric(18,4) not null check (qty > 0),
  entered_qty numeric(18,4) check (entered_qty is null or entered_qty > 0),
  entered_unit text,
  -- The lot's cost per base unit; value = qty × cost (spec §6).
  unit_cost_thb numeric(18,4) not null check (unit_cost_thb >= 0),
  value_thb numeric(18,4) generated always as (round(qty * unit_cost_thb, 4)) stored,
  -- Optional evidence: a photo link or a document reference (spec §5 "แนบหลักฐาน (ถ้ามี)").
  evidence text check (evidence is null or (btrim(evidence) <> '' and length(evidence) <= 500)),
  movement_id bigint not null unique references public.stock_movements (id),
  -- Where the waste came from: 'manual' (the waste screen) or e.g. ('pos_line', 'E-1009/L1').
  source_type text not null default 'manual' check (btrim(source_type) <> ''),
  source_id text,
  recorded_by uuid references public.app_users (id),
  system_actor text,
  recorded_at timestamptz not null,
  business_date date not null,
  created_at timestamptz not null default now(),
  constraint waste_records_actor check (recorded_by is not null or system_actor is not null)
);
create index waste_records_site_recorded on public.waste_records (site_id, recorded_at desc);
create index waste_records_location_id on public.waste_records (location_id);
create index waste_records_item_id on public.waste_records (item_id);
create index waste_records_lot_id on public.waste_records (lot_id);
create index waste_records_recorded_by on public.waste_records (recorded_by);
create index waste_records_source on public.waste_records (source_type, source_id);

-- Read-only to app roles; written only by the definer-owned functions below.
revoke all on public.waste_records from anon, authenticated;
grant select on public.waste_records to authenticated;
alter table public.waste_records enable row level security;
create policy waste_records_select on public.waste_records for select to authenticated
  using (app.can_access_site(site_id) or app.has_role('admin'));

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Next W-YYMM-NNN for the current Bangkok month. Serialised so two records never share a code.
create function app.next_waste_code() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  v_prefix text := 'W-' || to_char(app.today(), 'YYMM') || '-';
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.waste_records.code'));
  select coalesce(max(substring(code from length(v_prefix) + 1)::integer), 0) + 1 into v_next
    from public.waste_records
   where starts_with(code, v_prefix) and substring(code from length(v_prefix) + 1) ~ '^[0-9]+$';
  -- lpad would truncate past 999; longer numbers are kept whole.
  return v_prefix || case when v_next < 1000 then lpad(v_next::text, 3, '0') else v_next::text end;
end $$;

-- One waste record against a known lot: locks the lot, refuses more than its free stock
-- (on hand − reserved) with insufficient_stock, writes the `waste` movement at app.now()
-- and the record. The caller has already checked role and site. Attributed to auth.uid(), or
-- with no session to p_system_actor.
create function app.write_waste(
  p_lot_id uuid,
  p_qty numeric,
  p_waste_type public.waste_type,
  p_reason text,
  p_source_type text default 'manual',
  p_source_id text default null,
  p_evidence text default null,
  p_entered_qty numeric default null,
  p_entered_unit text default null,
  p_business_date date default null,
  p_system_actor text default null
) returns public.waste_records
language plpgsql volatile set search_path = ''
as $$
declare
  v_lot public.lots%rowtype;
  v_code text;
  v_movement bigint;
  v_row public.waste_records%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
begin
  if v_reason is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_qty is null or p_qty <= 0 or p_waste_type is null then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'waste quantity must be positive';
  end if;
  select * into v_lot from public.lots where id = p_lot_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'lot ' || coalesce(p_lot_id::text, 'null');
  end if;
  if p_qty > v_lot.qty_on_hand - v_lot.qty_reserved then
    raise exception 'insufficient_stock' using errcode = 'P0001',
      detail = json_build_object('lot', v_lot.code, 'required', p_qty,
                                 'available', v_lot.qty_on_hand - v_lot.qty_reserved)::text;
  end if;

  v_code := app.next_waste_code();
  v_movement := app.post_movement(p_lot_id, 'waste', -p_qty, 'waste_record', v_code, v_reason, null, p_system_actor);
  insert into public.waste_records (
    code, site_id, location_id, item_id, lot_id, waste_type, reason, qty, entered_qty, entered_unit,
    unit_cost_thb, evidence, movement_id, source_type, source_id, recorded_by, system_actor, recorded_at,
    business_date, created_at)
  values (
    v_code, v_lot.site_id, v_lot.location_id, v_lot.item_id, v_lot.id, p_waste_type, v_reason, p_qty,
    p_entered_qty, nullif(btrim(p_entered_unit), ''), v_lot.unit_cost_thb, nullif(btrim(p_evidence), ''),
    v_movement, coalesce(nullif(btrim(p_source_type), ''), 'manual'), nullif(btrim(p_source_id), ''),
    auth.uid(), p_system_actor, app.now(), coalesce(p_business_date, app.today()), app.now())
  returning * into v_row;
  return v_row;
end $$;

-- Waste of several lots in one call, for flows that already know which lots the stock came from
-- (ticket 13: a refunded dish is written off against the lots its sale consumed).
-- p_lines = [{"lot_id": uuid, "qty": base-unit number}, ...]; all lines or none.
create function app.record_waste_lines(
  p_lines jsonb,
  p_waste_type public.waste_type,
  p_reason text,
  p_source_type text,
  p_source_id text,
  p_business_date date default null,
  p_system_actor text default null
) returns setof public.waste_records
language plpgsql volatile set search_path = ''
as $$
declare
  v_line jsonb;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'p_lines must be a non-empty array';
  end if;
  for v_line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line -> 'qty') is distinct from 'number' then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'each line needs a numeric qty';
    end if;
    return next app.write_waste(
      (v_line ->> 'lot_id')::uuid, (v_line ->> 'qty')::numeric, p_waste_type, p_reason,
      p_source_type, p_source_id, null, null, null, p_business_date, p_system_actor);
  end loop;
end $$;

revoke all on function
  app.next_waste_code(),
  app.write_waste(uuid, numeric, public.waste_type, text, text, text, text, numeric, text, date, text),
  app.record_waste_lines(jsonb, public.waste_type, text, text, text, date, text)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Command
-- ---------------------------------------------------------------------------

-- Record waste from one lot (spec §4.7). Warehouse and branch staff, branch managers and admins,
-- on lots of their own sites; executives and purchasing roles cannot. p_qty is in p_unit (the
-- item's base unit when null, or one of its unit conversions). Idempotent on p_idempotency_key.
-- Returns {"result": "ok" | "duplicate", "waste_id", "code", "lot_id", "lot_code", "item_code",
--          "waste_type", "qty", "unit_cost_thb", "value_thb", "movement_id", "qty_on_hand"}.
create function public.record_waste(
  p_lot_id uuid,
  p_qty numeric,
  p_waste_type public.waste_type,
  p_reason text,
  p_idempotency_key text,
  p_unit text default null,
  p_evidence text default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_lot public.lots%rowtype;
  v_item public.items%rowtype;
  v_prev jsonb;
  v_unit text;
  v_base numeric;
  v_row public.waste_records%rowtype;
  v_result jsonb;
begin
  perform app.require_role(array['admin', 'warehouse_staff', 'branch_manager', 'branch_staff']::public.app_role[]);
  select * into v_lot from public.lots where id = p_lot_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'lot';
  end if;
  perform app.require_site(v_lot.site_id);
  select * into v_item from public.items where id = v_lot.item_id;
  v_unit := coalesce(nullif(btrim(p_unit), ''), v_item.base_unit::text);

  v_prev := app.command_start('record_waste', p_idempotency_key, v_lot.site_id, jsonb_build_object(
    'lot_id', p_lot_id, 'qty', p_qty, 'unit', v_unit, 'waste_type', p_waste_type,
    'reason', btrim(p_reason), 'evidence', nullif(btrim(p_evidence), '')));
  if v_prev is not null then
    return v_prev;
  end if;

  if p_qty is null or p_qty <= 0 then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'waste quantity must be positive';
  end if;
  v_base := public.to_base(v_item.id, p_qty, v_unit);
  v_row := app.write_waste(p_lot_id, v_base, p_waste_type, p_reason, 'manual', null, p_evidence,
                           case when v_unit = v_item.base_unit::text then null else p_qty end,
                           case when v_unit = v_item.base_unit::text then null else v_unit end);

  v_result := jsonb_build_object(
    'waste_id', v_row.id, 'code', v_row.code, 'lot_id', v_lot.id, 'lot_code', v_lot.code,
    'item_code', v_item.code, 'waste_type', v_row.waste_type, 'qty', v_row.qty,
    'unit_cost_thb', v_row.unit_cost_thb, 'value_thb', v_row.value_thb, 'movement_id', v_row.movement_id,
    'qty_on_hand', (select qty_on_hand from public.lots where id = p_lot_id));
  return app.command_finish('record_waste', p_idempotency_key, v_result);
end $$;

revoke all on function public.record_waste(uuid, numeric, public.waste_type, text, text, text, text) from public, anon;
grant execute on function public.record_waste(uuid, numeric, public.waste_type, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- Waste records with their site, location, item and lot, for the waste list and reports.
-- security_invoker, so RLS on waste_records (and the joined tables) applies to the caller.
create view public.waste_record_details with (security_invoker = true) as
select
  w.id,
  w.code,
  w.site_id,
  s.code as site_code,
  s.name_th as site_name_th,
  s.type as site_type,
  w.location_id,
  loc.code as location_code,
  loc.name_th as location_name_th,
  w.item_id,
  i.code as item_code,
  i.name_th as item_name_th,
  i.category,
  i.base_unit,
  w.lot_id,
  l.code as lot_code,
  l.expires_on,
  w.waste_type,
  w.reason,
  w.qty,
  w.entered_qty,
  w.entered_unit,
  w.unit_cost_thb,
  w.value_thb,
  w.evidence,
  w.movement_id,
  w.source_type,
  w.source_id,
  w.recorded_by,
  coalesce(app.user_name(w.recorded_by), w.system_actor) as recorded_by_name,
  w.recorded_at,
  w.business_date
from public.waste_records w
join public.sites s on s.id = w.site_id
join public.locations loc on loc.id = w.location_id
join public.items i on i.id = w.item_id
join public.lots l on l.id = w.lot_id;

revoke all on public.waste_record_details from anon, authenticated;
grant select on public.waste_record_details to authenticated;
