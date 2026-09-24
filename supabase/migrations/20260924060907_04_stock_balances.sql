-- 04 stock balances: available stock per lot, per location and per site, computed from the
-- ledger by the spec §6 formula, plus the movement history of each lot.
--
--   ยอดพร้อมใช้ = รับเข้า + รับโอน + กลับเข้าที่ผ่านตรวจ − เบิก/ขาย − ส่งโอน − ของเสีย ± ปรับยอด − ยอดที่กันไว้
--
-- In-transit stock is never in these views: shipping writes a transfer_out movement out of the
-- warehouse lot, and the branch lot only receives stock when the transfer is received (ticket 08).
-- A reversal is counted in the column of the movement it reverses (a cancelled sale lowers
-- qty_used). Every view is security_invoker, so the caller's RLS on lots/sites/locations applies.
--
-- Two quantities, on purpose:
--   available_qty  the §6 formula: on hand − reserved, including lots that have expired
--                  (they are still physically there until written off as waste)
--   usable_qty     what the lot picker can take now: available in lots not yet expired

-- Alert thresholds (spec §5 settings "ค่าการแจ้งเตือน"); one row.
create table public.stock_settings (
  id boolean primary key default true check (id),
  -- A lot is near expiry when it expires within this many days of today (inclusive).
  near_expiry_days integer not null default 2 check (near_expiry_days >= 0),
  updated_at timestamptz not null default now()
);
insert into public.stock_settings (id) values (true);

revoke all on public.stock_settings from anon, authenticated;
grant select on public.stock_settings to authenticated;
alter table public.stock_settings enable row level security;
create policy stock_settings_select on public.stock_settings for select to authenticated using (true);

create function app.near_expiry_days() returns integer
language sql stable set search_path = ''
as $$ select coalesce((select near_expiry_days from public.stock_settings where id), 2) $$;

-- 'expired' (expires_on before today), 'near_expiry' (within near_expiry_days), or 'ok'.
create function app.expiry_status(p_expires_on date) returns text
language sql stable set search_path = ''
as $$
  select case
    when p_expires_on < app.today() then 'expired'
    when p_expires_on <= app.today() + app.near_expiry_days() then 'near_expiry'
    else 'ok'
  end
$$;

-- Display name of the user who wrote a movement. app_users is readable only by the user
-- themself and admins, but a lot's history must show its actors to everyone who can see the lot.
create function app.user_name(p_user_id uuid) returns text
language sql stable security definer set search_path = ''
as $$ select name_th from public.app_users where id = p_user_id $$;

revoke all on function app.near_expiry_days(), app.expiry_status(date), app.user_name(uuid) from public, anon;
grant execute on function app.near_expiry_days(), app.expiry_status(date), app.user_name(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Per lot
-- ---------------------------------------------------------------------------

create view public.lot_balances with (security_invoker = true) as
select
  l.id as lot_id,
  l.code as lot_code,
  l.site_id,
  s.code as site_code,
  s.name_th as site_name_th,
  s.type as site_type,
  l.location_id,
  loc.code as location_code,
  loc.name_th as location_name_th,
  l.item_id,
  i.code as item_code,
  i.name_th as item_name_th,
  i.category,
  i.base_unit,
  i.lot_policy,
  l.received_at,
  l.expires_on,
  l.expires_on - app.today() as days_to_expiry,
  app.expiry_status(l.expires_on) as expiry_status,
  l.unit_cost_thb,
  -- spec §6 terms, each a positive quantity except qty_adjusted (signed)
  f.qty_received,
  f.qty_transferred_in,
  f.qty_restocked,
  f.qty_used,
  f.qty_transferred_out,
  f.qty_wasted,
  f.qty_adjusted,
  f.on_hand_qty,
  l.qty_reserved as reserved_qty,
  f.on_hand_qty - l.qty_reserved as available_qty,
  case when l.expires_on >= app.today() then f.on_hand_qty - l.qty_reserved else 0 end as usable_qty,
  round(f.on_hand_qty * l.unit_cost_thb, 4) as value_thb,
  f.last_movement_at
from public.lots l
join public.sites s on s.id = l.site_id
join public.locations loc on loc.id = l.location_id
join public.items i on i.id = l.item_id
cross join lateral (
  select
    coalesce(sum(e.qty) filter (where e.kind in ('opening_balance', 'receipt')), 0) as qty_received,
    coalesce(sum(e.qty) filter (where e.kind = 'transfer_in'), 0) as qty_transferred_in,
    coalesce(sum(e.qty) filter (where e.kind = 'restock_inspected'), 0) as qty_restocked,
    coalesce(-sum(e.qty) filter (where e.kind = 'sale'), 0) as qty_used,
    coalesce(-sum(e.qty) filter (where e.kind = 'transfer_out'), 0) as qty_transferred_out,
    coalesce(-sum(e.qty) filter (where e.kind = 'waste'), 0) as qty_wasted,
    coalesce(sum(e.qty) filter (where e.kind in ('count_adjustment', 'adjustment')), 0) as qty_adjusted,
    coalesce(sum(e.qty), 0) as on_hand_qty,
    max(e.occurred_at) as last_movement_at
  from (
    select m.qty, m.occurred_at, coalesce(o.movement_type, m.movement_type) as kind
      from public.stock_movements m
      left join public.stock_movements o on o.id = m.reverses_id
     where m.lot_id = l.id
  ) e
) f;

-- ---------------------------------------------------------------------------
-- Per location × item and per site × item
-- ---------------------------------------------------------------------------

create view public.location_stock_balances with (security_invoker = true) as
select
  b.site_id, b.site_code, b.location_id, b.location_code, b.location_name_th,
  b.item_id, b.item_code, b.item_name_th, b.category, b.base_unit,
  sum(b.on_hand_qty) as on_hand_qty,
  sum(b.reserved_qty) as reserved_qty,
  sum(b.available_qty) as available_qty,
  sum(b.usable_qty) as usable_qty,
  sum(b.value_thb) as value_thb,
  count(*) filter (where b.on_hand_qty > 0) as lot_count
from public.lot_balances b
group by b.site_id, b.site_code, b.location_id, b.location_code, b.location_name_th,
         b.item_id, b.item_code, b.item_name_th, b.category, b.base_unit;

create view public.stock_balances with (security_invoker = true) as
select
  b.site_id, b.site_code, b.site_name_th, b.site_type,
  b.item_id, b.item_code, b.item_name_th, b.category, b.base_unit, b.lot_policy,
  sum(b.qty_received) as qty_received,
  sum(b.qty_transferred_in) as qty_transferred_in,
  sum(b.qty_restocked) as qty_restocked,
  sum(b.qty_used) as qty_used,
  sum(b.qty_transferred_out) as qty_transferred_out,
  sum(b.qty_wasted) as qty_wasted,
  sum(b.qty_adjusted) as qty_adjusted,
  sum(b.on_hand_qty) as on_hand_qty,
  sum(b.reserved_qty) as reserved_qty,
  sum(b.available_qty) as available_qty,
  sum(b.usable_qty) as usable_qty,
  coalesce(sum(b.on_hand_qty) filter (where b.expiry_status = 'expired'), 0) as expired_qty,
  sum(b.value_thb) as value_thb,
  count(*) filter (where b.on_hand_qty > 0) as lot_count,
  min(b.expires_on) filter (where b.on_hand_qty > 0 and b.expiry_status <> 'expired') as next_expires_on,
  -- The reorder point that applies at this site: central for the warehouse, branch otherwise.
  max(case when b.site_type = 'central' then i.reorder_point_central else i.reorder_point_branch end) as reorder_point
from public.lot_balances b
join public.items i on i.id = b.item_id
group by b.site_id, b.site_code, b.site_name_th, b.site_type,
         b.item_id, b.item_code, b.item_name_th, b.category, b.base_unit, b.lot_policy;

-- ---------------------------------------------------------------------------
-- Movement history, with the running lot balance after each movement
-- ---------------------------------------------------------------------------

create view public.stock_movement_history with (security_invoker = true) as
select
  m.id,
  m.occurred_at,
  m.movement_type,
  o.movement_type as reverses_type,
  m.reverses_id,
  m.site_id,
  m.location_id,
  m.item_id,
  m.lot_id,
  l.code as lot_code,
  i.base_unit,
  m.qty,
  sum(m.qty) over (partition by m.lot_id order by m.id) as balance_after,
  m.unit_cost_thb,
  m.value_thb,
  m.source_type,
  m.source_id,
  m.actor_id,
  coalesce(app.user_name(m.actor_id), m.system_actor) as actor_name,
  m.note
from public.stock_movements m
join public.lots l on l.id = m.lot_id
join public.items i on i.id = m.item_id
left join public.stock_movements o on o.id = m.reverses_id;

revoke all on public.lot_balances, public.location_stock_balances, public.stock_balances,
  public.stock_movement_history from anon, authenticated;
grant select on public.lot_balances, public.location_stock_balances, public.stock_balances,
  public.stock_movement_history to authenticated;
