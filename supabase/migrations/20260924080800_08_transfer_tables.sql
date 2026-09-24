-- 08 branch replenishment (spec §2, §4.5, §8.3): a branch asks the central warehouse for stock
-- (replenishment request), the warehouse approves it, picks lots by lot policy and ships it
-- (transfer, now in transit), and the branch confirms what arrived. A shortfall on receipt is
-- a transfer discrepancy, held for investigation.
--
-- Stock moves only in the commands of the next migration:
--   ship_transfer     transfer_out movements from the warehouse lots (app.consume_lots)
--   receive_transfer  transfer_in movements into new branch lots, one per shipped lot
-- In-transit stock is the shipped quantity of transfers not yet received. It is in no balance
-- view (spec §6): it has left the warehouse lots and not yet entered any branch lot.
--
-- Visibility: a branch sees the requests and transfers addressed to it; the central warehouse's
-- members (and every all-sites user) see all of them, because every document names both sites.

create type public.replenishment_status as enum ('submitted', 'approved', 'rejected', 'shipped', 'received');
create type public.transfer_status as enum ('in_transit', 'received');
create type public.discrepancy_status as enum ('under_investigation', 'resolved');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.replenishment_requests (
  id uuid primary key default gen_random_uuid(),
  -- RQ-YYMM-NNN, numbered per Bangkok calendar month.
  code text not null unique,
  -- The branch asking for stock.
  site_id uuid not null references public.sites (id),
  -- The central warehouse that supplies it (spec §11.3 assumption: central → branch only).
  from_site_id uuid not null references public.sites (id),
  status public.replenishment_status not null default 'submitted',
  note text,
  needed_on date,
  requested_by uuid not null references public.app_users (id),
  requested_at timestamptz not null default now(),
  approved_by uuid references public.app_users (id),
  approved_at timestamptz,
  approval_note text,
  rejected_by uuid references public.app_users (id),
  rejected_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  constraint replenishment_requests_sites check (site_id <> from_site_id),
  constraint replenishment_requests_approved check (
    status not in ('approved', 'shipped', 'received') or (approved_by is not null and approved_at is not null)),
  constraint replenishment_requests_rejected check (
    status <> 'rejected' or (rejected_by is not null and rejected_at is not null and btrim(rejection_reason) <> ''))
);
create index replenishment_requests_site_id on public.replenishment_requests (site_id);
create index replenishment_requests_from_site_id on public.replenishment_requests (from_site_id);
create index replenishment_requests_status on public.replenishment_requests (status);
create index replenishment_requests_requested_by on public.replenishment_requests (requested_by);
create index replenishment_requests_approved_by on public.replenishment_requests (approved_by);
create index replenishment_requests_rejected_by on public.replenishment_requests (rejected_by);

create table public.replenishment_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.replenishment_requests (id) on delete cascade,
  line_no integer not null check (line_no > 0),
  item_id uuid not null references public.items (id),
  -- Base units. The form may take another unit; the command converts it with public.to_base.
  qty_requested numeric(18,4) not null check (qty_requested > 0),
  -- What the warehouse agreed to send (base units); null until approved. 0 drops the line.
  qty_approved numeric(18,4) check (qty_approved >= 0),
  note text,
  unique (request_id, line_no),
  unique (request_id, item_id)
);
-- The unique indexes serve request_id.
create index replenishment_request_lines_item_id on public.replenishment_request_lines (item_id);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  -- TR-YYMM-NNN, numbered per Bangkok calendar month.
  code text not null unique,
  -- One shipment per request.
  request_id uuid not null unique references public.replenishment_requests (id),
  from_site_id uuid not null references public.sites (id),
  to_site_id uuid not null references public.sites (id),
  status public.transfer_status not null default 'in_transit',
  shipped_by uuid not null references public.app_users (id),
  shipped_at timestamptz not null,
  received_by uuid references public.app_users (id),
  received_at timestamptz,
  receive_note text,
  created_at timestamptz not null default now(),
  constraint transfers_sites check (from_site_id <> to_site_id),
  constraint transfers_received check (status <> 'received' or (received_by is not null and received_at is not null))
);
create index transfers_from_site_id on public.transfers (from_site_id);
create index transfers_to_site_id on public.transfers (to_site_id);
create index transfers_status on public.transfers (status);
create index transfers_shipped_by on public.transfers (shipped_by);
create index transfers_received_by on public.transfers (received_by);

create table public.transfer_lines (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfers (id) on delete cascade,
  line_no integer not null check (line_no > 0),
  item_id uuid not null references public.items (id),
  -- Base units shipped (the sum of this line's lot picks).
  qty_shipped numeric(18,4) not null check (qty_shipped > 0),
  -- Base units the branch confirmed; null while in transit.
  qty_received numeric(18,4) check (qty_received >= 0 and qty_received <= qty_shipped),
  receive_note text,
  unique (transfer_id, line_no),
  unique (transfer_id, item_id)
);
create index transfer_lines_item_id on public.transfer_lines (item_id);

-- The warehouse lots each line was picked from, with a snapshot of the lot (code, expiry, cost)
-- so the branch can see what it was sent without reading the warehouse's lots, and the branch
-- lot each pick became on receipt.
create table public.transfer_lot_picks (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfers (id) on delete cascade,
  transfer_line_id uuid not null references public.transfer_lines (id) on delete cascade,
  pick_no integer not null check (pick_no > 0),
  source_lot_id uuid not null references public.lots (id),
  source_lot_code text not null,
  source_location_code text not null,
  expires_on date not null,
  unit_cost_thb numeric(18,4) not null check (unit_cost_thb >= 0),
  qty numeric(18,4) not null check (qty > 0),
  out_movement_id bigint not null references public.stock_movements (id),
  qty_received numeric(18,4) check (qty_received >= 0 and qty_received <= qty),
  dest_lot_id uuid references public.lots (id),
  in_movement_id bigint references public.stock_movements (id),
  unique (transfer_line_id, pick_no)
);
create index transfer_lot_picks_transfer_id on public.transfer_lot_picks (transfer_id);
create index transfer_lot_picks_source_lot_id on public.transfer_lot_picks (source_lot_id);
create index transfer_lot_picks_dest_lot_id on public.transfer_lot_picks (dest_lot_id);
create index transfer_lot_picks_out_movement_id on public.transfer_lot_picks (out_movement_id);
create index transfer_lot_picks_in_movement_id on public.transfer_lot_picks (in_movement_id);

-- A line received short of what was shipped (spec §8.3): the missing quantity left the warehouse
-- and never reached the branch, so it is recorded here for investigation.
create table public.transfer_discrepancies (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfers (id) on delete cascade,
  transfer_line_id uuid not null unique references public.transfer_lines (id) on delete cascade,
  item_id uuid not null references public.items (id),
  qty_shipped numeric(18,4) not null check (qty_shipped > 0),
  qty_received numeric(18,4) not null check (qty_received >= 0 and qty_received < qty_shipped),
  qty_diff numeric(18,4) generated always as (qty_shipped - qty_received) stored,
  -- Cost of the missing quantity, from the lots it was picked from.
  value_thb numeric(18,4) not null check (value_thb >= 0),
  status public.discrepancy_status not null default 'under_investigation',
  note text not null check (btrim(note) <> ''),
  reported_by uuid not null references public.app_users (id),
  reported_at timestamptz not null,
  resolved_by uuid references public.app_users (id),
  resolved_at timestamptz,
  resolution text,
  constraint transfer_discrepancies_resolved check (
    status <> 'resolved' or (resolved_by is not null and resolved_at is not null and btrim(resolution) <> ''))
);
create index transfer_discrepancies_transfer_id on public.transfer_discrepancies (transfer_id);
create index transfer_discrepancies_item_id on public.transfer_discrepancies (item_id);
create index transfer_discrepancies_status on public.transfer_discrepancies (status);
create index transfer_discrepancies_reported_by on public.transfer_discrepancies (reported_by);
create index transfer_discrepancies_resolved_by on public.transfer_discrepancies (resolved_by);

-- ---------------------------------------------------------------------------
-- Reads. Writes go only through the command functions (next migration).
-- ---------------------------------------------------------------------------

revoke all on public.replenishment_requests, public.replenishment_request_lines, public.transfers,
  public.transfer_lines, public.transfer_lot_picks, public.transfer_discrepancies from anon, authenticated;
grant select on public.replenishment_requests, public.replenishment_request_lines, public.transfers,
  public.transfer_lines, public.transfer_lot_picks, public.transfer_discrepancies to authenticated;

alter table public.replenishment_requests enable row level security;
alter table public.replenishment_request_lines enable row level security;
alter table public.transfers enable row level security;
alter table public.transfer_lines enable row level security;
alter table public.transfer_lot_picks enable row level security;
alter table public.transfer_discrepancies enable row level security;

-- Either end of the document: the branch sees its own, the warehouse sees every branch's.
create policy replenishment_requests_select on public.replenishment_requests for select to authenticated
  using (app.can_access_site(site_id) or app.can_access_site(from_site_id));
create policy transfers_select on public.transfers for select to authenticated
  using (app.can_access_site(to_site_id) or app.can_access_site(from_site_id));
-- Children are visible exactly when their parent is (the subquery runs under the parent's policy).
create policy replenishment_request_lines_select on public.replenishment_request_lines for select to authenticated
  using (exists (select 1 from public.replenishment_requests r where r.id = request_id));
create policy transfer_lines_select on public.transfer_lines for select to authenticated
  using (exists (select 1 from public.transfers t where t.id = transfer_id));
create policy transfer_lot_picks_select on public.transfer_lot_picks for select to authenticated
  using (exists (select 1 from public.transfers t where t.id = transfer_id));
create policy transfer_discrepancies_select on public.transfer_discrepancies for select to authenticated
  using (exists (select 1 from public.transfers t where t.id = transfer_id));

-- ---------------------------------------------------------------------------
-- In transit (spec §6: in no site's balance). security_invoker, so the transfer RLS applies.
-- ---------------------------------------------------------------------------

create view public.transfers_in_transit with (security_invoker = true) as
select
  t.id as transfer_id,
  t.code as transfer_code,
  t.request_id,
  t.from_site_id,
  t.to_site_id,
  t.shipped_at,
  l.id as transfer_line_id,
  l.item_id,
  i.code as item_code,
  i.name_th as item_name_th,
  i.base_unit,
  l.qty_shipped as qty
from public.transfers t
join public.transfer_lines l on l.transfer_id = t.id
join public.items i on i.id = l.item_id
where t.status = 'in_transit';

-- Per destination branch × item.
create view public.in_transit_balances with (security_invoker = true) as
select
  v.to_site_id, v.item_id, v.item_code, v.item_name_th, v.base_unit,
  sum(v.qty) as qty,
  count(distinct v.transfer_id) as transfer_count
from public.transfers_in_transit v
group by v.to_site_id, v.item_id, v.item_code, v.item_name_th, v.base_unit;

revoke all on public.transfers_in_transit, public.in_transit_balances from anon, authenticated;
grant select on public.transfers_in_transit, public.in_transit_balances to authenticated;
