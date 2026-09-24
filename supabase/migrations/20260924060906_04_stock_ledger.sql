-- 04 stock ledger: lots, the append-only stock movement ledger, the command log that makes
-- stock-moving commands idempotent, the shared lot picker (FEFO/FIFO), and the first two
-- stock commands: post_opening_balance and adjust_stock.
--
-- How stock works everywhere after this migration:
--   * A lot is one received batch of one item at one location, with expiry date and unit cost.
--   * Every change to a lot's quantity is one row in stock_movements (signed qty in base units).
--     Rows are never updated or deleted; a correction is a new `reversal` movement.
--   * lots.qty_on_hand is a cache of the lot's ledger sum, maintained only by the insert trigger
--     on stock_movements. It exists so the picker can lock a lot row and read its balance in one
--     step; public.lot_balances (next migration) recomputes it from the ledger.
--   * Commands (security definer, in public) call the helpers in schema `app`:
--       app.command_start / app.command_finish   idempotency (command_log)
--       app.utc_text                             timestamptz for a command_start request, TimeZone-proof
--       app.pick_lots                            choose lots by lot policy, lock them, no partial picks
--       app.consume_lots                         pick_lots + one negative movement per picked lot
--       app.post_movement                        write one movement against a known lot
--       app.create_lot                           create an empty lot (receipts, transfers, opening)
--       app.usable_qty                           non-expired, unreserved stock of an item at a site

-- Movement types for every MVP flow; sign rules are enforced by stock_movements_sign.
--   opening_balance  (+) go-live stock per lot                      ticket 04
--   receipt          (+) goods received against a PO                 ticket 07
--   transfer_out     (−) shipped from the warehouse (now in transit) ticket 08
--   transfer_in      (+) received at the branch                      ticket 08
--   sale             (−) POS sale deducted by recipe                 ticket 09
--   waste            (−) recorded waste                              tickets 10, 13
--   restock_inspected(+) cooked food returned and passed inspection  ticket 13
--   count_adjustment (±) approved stock count variance               ticket 11
--   adjustment       (±) manual admin correction with reason         ticket 04
--   reversal         (∓) cancels (part of) an earlier movement, same lot, opposite sign
create type public.movement_type as enum (
  'opening_balance', 'receipt', 'transfer_out', 'transfer_in', 'sale', 'waste',
  'restock_inspected', 'count_adjustment', 'adjustment', 'reversal'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.lots (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (btrim(code) = code and code <> ''),
  -- site_id is the location's site, denormalised so RLS and balances filter without a join.
  site_id uuid not null references public.sites (id),
  location_id uuid not null references public.locations (id),
  item_id uuid not null references public.items (id),
  received_at timestamptz not null,
  expires_on date not null,
  -- THB per base unit, the actual receipt price excluding tax and shipping (CLAUDE.md assumption).
  unit_cost_thb numeric(18,4) not null check (unit_cost_thb >= 0),
  -- Cache of sum(stock_movements.qty) for this lot; written only by app.apply_movement().
  qty_on_hand numeric(18,4) not null default 0 check (qty_on_hand >= 0),
  -- Stock held for a document but not yet moved (spec §6 "ยอดที่กันไว้"). No MVP flow reserves
  -- yet; the picker and balances already subtract it so a later ticket only has to set it.
  qty_reserved numeric(18,4) not null default 0 check (qty_reserved >= 0 and qty_reserved <= qty_on_hand),
  -- Where the lot came from, e.g. ('opening_balance', 'OPENING-CW-PORK-A') or ('goods_receipt', <id>).
  source_type text not null,
  source_id text not null,
  created_at timestamptz not null default now()
);
create index lots_site_item on public.lots (site_id, item_id);
create index lots_location_id on public.lots (location_id);
create index lots_item_id on public.lots (item_id);

-- The locations foreign key cannot say "the location belongs to site_id", so check it.
create function app.lots_check_site() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not exists (select 1 from public.locations l where l.id = new.location_id and l.site_id = new.site_id) then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'lot location is not in lot site';
  end if;
  return new;
end $$;
create trigger lots_check_site before insert or update of site_id, location_id on public.lots
  for each row execute function app.lots_check_site();

create table public.command_log (
  id bigint generated always as identity primary key,
  -- Command name (the function), e.g. 'post_opening_balance'; keys are unique per command.
  command text not null,
  idempotency_key text not null check (btrim(idempotency_key) <> ''),
  site_id uuid references public.sites (id),
  actor_id uuid references public.app_users (id),
  -- The normalised input of the first call; a replay with different input is rejected.
  request jsonb,
  -- What the first call returned; a replay returns this with result = 'duplicate'.
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (command, idempotency_key)
);
create index command_log_site_id on public.command_log (site_id);
create index command_log_actor_id on public.command_log (actor_id);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null,
  movement_type public.movement_type not null,
  -- site/location/item are copied from the lot by the insert trigger; callers pass lot_id.
  site_id uuid not null references public.sites (id),
  location_id uuid not null references public.locations (id),
  item_id uuid not null references public.items (id),
  lot_id uuid not null references public.lots (id),
  -- Signed quantity in the item's base unit: positive into the lot, negative out of it.
  qty numeric(18,4) not null check (qty <> 0),
  -- The lot's unit cost when the movement was written (lot cost never changes, but this keeps
  -- the value self-contained for reports).
  unit_cost_thb numeric(18,4) not null check (unit_cost_thb >= 0),
  value_thb numeric(18,4) generated always as (round(qty * unit_cost_thb, 4)) stored,
  -- Source document (spec §6): e.g. ('goods_receipt', <id>), ('pos_line', 'E-1001/L1').
  source_type text not null check (btrim(source_type) <> ''),
  source_id text not null check (btrim(source_id) <> ''),
  reverses_id bigint references public.stock_movements (id),
  -- Who wrote it: a user, or a named system (e.g. 'pos:POS-DEMO') when there is no session.
  actor_id uuid references public.app_users (id),
  system_actor text,
  note text,
  created_at timestamptz not null default now(),
  constraint stock_movements_actor check (actor_id is not null or system_actor is not null),
  constraint stock_movements_reversal check ((movement_type = 'reversal') = (reverses_id is not null)),
  constraint stock_movements_sign check (
    case movement_type
      when 'opening_balance' then qty > 0
      when 'receipt' then qty > 0
      when 'transfer_in' then qty > 0
      when 'restock_inspected' then qty > 0
      when 'transfer_out' then qty < 0
      when 'sale' then qty < 0
      when 'waste' then qty < 0
      else true
    end
  )
);
create index stock_movements_lot on public.stock_movements (lot_id, occurred_at);
create index stock_movements_site_item on public.stock_movements (site_id, item_id, occurred_at);
create index stock_movements_location_id on public.stock_movements (location_id);
create index stock_movements_item_id on public.stock_movements (item_id);
create index stock_movements_source on public.stock_movements (source_type, source_id);
create index stock_movements_reverses_id on public.stock_movements (reverses_id) where reverses_id is not null;
create index stock_movements_actor_id on public.stock_movements (actor_id);

-- ---------------------------------------------------------------------------
-- Ledger triggers
-- ---------------------------------------------------------------------------

-- Before each insert: lock the lot, copy its site/location/item/cost onto the movement,
-- validate a reversal against its original, and move the lot's cached balance. The lot row
-- lock serialises every writer of the same lot, so concurrent commands cannot overdraw it.
create function app.apply_movement() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_lot public.lots%rowtype;
  v_orig public.stock_movements%rowtype;
  v_reversed numeric;
begin
  select * into v_lot from public.lots where id = new.lot_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'lot ' || coalesce(new.lot_id::text, 'null');
  end if;
  new.site_id := v_lot.site_id;
  new.location_id := v_lot.location_id;
  new.item_id := v_lot.item_id;
  -- Value always comes from the lot actually moved (spec §6: cost of the lots really consumed).
  new.unit_cost_thb := v_lot.unit_cost_thb;
  new.occurred_at := coalesce(new.occurred_at, app.now());
  new.actor_id := coalesce(new.actor_id, auth.uid());

  if new.reverses_id is not null then
    select * into v_orig from public.stock_movements where id = new.reverses_id;
    if not found then
      raise exception 'not_found' using errcode = 'P0001', hint = 'movement ' || new.reverses_id;
    end if;
    if v_orig.movement_type = 'reversal' or v_orig.lot_id <> new.lot_id or sign(v_orig.qty) = sign(new.qty) then
      raise exception 'invalid_reversal' using errcode = 'P0001',
        hint = 'a reversal goes back into the same lot with the opposite sign, and cannot itself be reversed';
    end if;
    select coalesce(sum(r.qty), 0) into v_reversed from public.stock_movements r where r.reverses_id = v_orig.id;
    if abs(v_reversed + new.qty) > abs(v_orig.qty) then
      raise exception 'already_reversed' using errcode = 'P0001', hint = 'movement ' || v_orig.id;
    end if;
  end if;

  if v_lot.qty_on_hand + new.qty < 0 then
    raise exception 'insufficient_stock' using errcode = 'P0001',
      detail = json_build_object('lot', v_lot.code, 'required', -new.qty, 'available', v_lot.qty_on_hand)::text;
  end if;
  update public.lots set qty_on_hand = qty_on_hand + new.qty where id = new.lot_id;
  return new;
end $$;
create trigger stock_movements_apply before insert on public.stock_movements
  for each row execute function app.apply_movement();

-- The ledger is append-only (CLAUDE.md invariant 2). Grants already deny app roles; this
-- trigger also stops the table owner and service role.
create function app.ledger_immutable() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'ledger_immutable' using errcode = 'P0001', hint = 'correct the ledger with a reversal movement';
end $$;
create trigger stock_movements_no_update before update or delete on public.stock_movements
  for each row execute function app.ledger_immutable();
create trigger stock_movements_no_truncate before truncate on public.stock_movements
  for each statement execute function app.ledger_immutable();

-- ---------------------------------------------------------------------------
-- Reads: site-scoped; every write goes through command functions.
-- ---------------------------------------------------------------------------

revoke all on public.lots, public.stock_movements, public.command_log from anon, authenticated;
revoke update, delete, truncate on public.stock_movements from service_role;
grant select on public.lots, public.stock_movements, public.command_log to authenticated;

alter table public.lots enable row level security;
alter table public.stock_movements enable row level security;
alter table public.command_log enable row level security;

create policy lots_select on public.lots for select to authenticated
  using (app.can_access_site(site_id) or app.has_role('admin'));
create policy stock_movements_select on public.stock_movements for select to authenticated
  using (app.can_access_site(site_id) or app.has_role('admin'));
-- The command log is an operations record; only admins look at it.
create policy command_log_select on public.command_log for select to authenticated
  using (app.has_role('admin'));

-- ---------------------------------------------------------------------------
-- Internal helpers (schema app; executable only by the definer-owned commands)
-- ---------------------------------------------------------------------------

-- A timestamptz as fixed UTC text ("2026-09-19T01:00:00.000000Z"), independent of the session
-- TimeZone. Commands put timestamps into their app.command_start request through this so the
-- fingerprint of a replay does not depend on the caller's TimeZone setting.
create function app.utc_text(p_at timestamptz) returns text
language sql immutable set search_path = ''
as $$ select to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') $$;

-- Start an idempotent command. Returns null when this key is new (the caller does the work and
-- then calls app.command_finish), or the first call's result with "result": "duplicate" when the
-- key was already used. A replay whose request differs from the first raises
-- idempotency_conflict. Concurrent calls with one key wait on the unique index, so exactly one
-- does the work.
create function app.command_start(p_command text, p_key text, p_site_id uuid, p_request jsonb)
returns jsonb
language plpgsql volatile set search_path = ''
as $$
declare
  v_row public.command_log%rowtype;
begin
  if nullif(btrim(p_key), '') is null then
    raise exception 'idempotency_key_required' using errcode = 'P0001';
  end if;
  insert into public.command_log (command, idempotency_key, site_id, actor_id, request, created_at)
  values (p_command, p_key, p_site_id, auth.uid(), p_request, app.now())
  on conflict (command, idempotency_key) do nothing;
  if found then
    return null;
  end if;

  select * into v_row from public.command_log where command = p_command and idempotency_key = p_key;
  if v_row.request is distinct from p_request then
    raise exception 'idempotency_conflict' using errcode = 'P0001',
      hint = 'key ' || p_key || ' was already used for ' || p_command || ' with different input';
  end if;
  return coalesce(v_row.result, '{}'::jsonb) || jsonb_build_object('result', 'duplicate');
end $$;

-- Record the result of a command started with app.command_start and return it with "result": "ok".
create function app.command_finish(p_command text, p_key text, p_result jsonb) returns jsonb
language plpgsql volatile set search_path = ''
as $$
begin
  update public.command_log set result = p_result, completed_at = app.now()
   where command = p_command and idempotency_key = p_key;
  if not found then
    raise exception 'command_not_started' using errcode = 'P0001', hint = p_command || ' ' || p_key;
  end if;
  return p_result || jsonb_build_object('result', 'ok');
end $$;

-- Create an empty lot; stock enters it with a positive movement afterwards.
create function app.create_lot(
  p_code text, p_location_id uuid, p_item_id uuid, p_received_at timestamptz, p_expires_on date,
  p_unit_cost_thb numeric, p_source_type text, p_source_id text
) returns uuid
language plpgsql volatile set search_path = ''
as $$
declare
  v_site uuid;
  v_id uuid;
begin
  if nullif(btrim(p_code), '') is null or p_item_id is null or p_received_at is null or p_expires_on is null
     or p_unit_cost_thb is null or p_unit_cost_thb < 0 or p_expires_on < (p_received_at at time zone 'Asia/Bangkok')::date then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select site_id into v_site from public.locations where id = p_location_id and is_active;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'location ' || coalesce(p_location_id::text, 'null');
  end if;
  if not exists (select 1 from public.items where id = p_item_id) then
    raise exception 'not_found' using errcode = 'P0001', hint = 'item ' || p_item_id;
  end if;
  if exists (select 1 from public.lots where code = btrim(p_code)) then
    raise exception 'duplicate_code' using errcode = 'P0001', hint = btrim(p_code);
  end if;
  insert into public.lots (code, site_id, location_id, item_id, received_at, expires_on, unit_cost_thb,
                           source_type, source_id, created_at)
  values (btrim(p_code), v_site, p_location_id, p_item_id, p_received_at, p_expires_on, p_unit_cost_thb,
          p_source_type, p_source_id, app.now())
  returning id into v_id;
  return v_id;
end $$;

-- Write one movement against a lot at app.now(), attributed to the caller (auth.uid()) or,
-- with no session, to p_system_actor. The insert trigger locks the lot and rejects overdrafts.
create function app.post_movement(
  p_lot_id uuid, p_type public.movement_type, p_qty numeric, p_source_type text, p_source_id text,
  p_note text default null, p_reverses_id bigint default null, p_system_actor text default null
) returns bigint
language plpgsql volatile set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.stock_movements (occurred_at, movement_type, site_id, location_id, item_id, lot_id, qty,
                                      unit_cost_thb, source_type, source_id, reverses_id, actor_id, system_actor, note)
  -- site/location/item/cost are placeholders the trigger overwrites from the lot.
  select app.now(), p_type, l.site_id, l.location_id, l.item_id, l.id, p_qty,
         l.unit_cost_thb, p_source_type, p_source_id, p_reverses_id, auth.uid(), p_system_actor, nullif(btrim(p_note), '')
    from public.lots l where l.id = p_lot_id
  returning id into v_id;
  if v_id is null then
    raise exception 'not_found' using errcode = 'P0001', hint = 'lot ' || coalesce(p_lot_id::text, 'null');
  end if;
  return v_id;
end $$;

-- Stock of an item at a site that can be picked now: lots not expired (expires_on >= today),
-- less reservations. Optionally one location.
create function app.usable_qty(p_site_id uuid, p_item_id uuid, p_location_id uuid default null) returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(sum(l.qty_on_hand - l.qty_reserved), 0)
    from public.lots l
   where l.site_id = p_site_id and l.item_id = p_item_id
     and (p_location_id is null or l.location_id = p_location_id)
     and l.expires_on >= app.today()
$$;

-- The shared lot picker (tickets 08, 09, 10, 13). Chooses lots of an item at a site in the
-- item's lot policy order, skipping expired lots (expires_on < today; a lot expiring today is
-- still usable), locks each chosen lot `for update`, and returns (lot, qty) picks totalling
-- exactly p_qty. When usable stock is short it raises insufficient_stock and returns nothing:
-- there are no partial picks. DETAIL carries {"item", "required", "available"} as JSON.
--   FEFO: earliest expires_on first, then earliest received_at
--   FIFO: earliest received_at first
create function app.pick_lots(p_site_id uuid, p_item_id uuid, p_qty numeric, p_location_id uuid default null)
returns table (lot_id uuid, lot_code text, qty numeric, expires_on date, unit_cost_thb numeric)
language plpgsql volatile set search_path = ''
as $$
declare
  v_policy public.lot_policy;
  v_item_code text;
  v_left numeric := p_qty;
  v_lot record;
  v_take numeric;
begin
  if p_qty is null or p_qty <= 0 or p_site_id is null then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'pick quantity must be positive';
  end if;
  select i.lot_policy, i.code into v_policy, v_item_code from public.items i where i.id = p_item_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'item ' || coalesce(p_item_id::text, 'null');
  end if;

  for v_lot in
    select l.id, l.code, l.qty_on_hand - l.qty_reserved as free, l.expires_on, l.unit_cost_thb
      from public.lots l
     where l.site_id = p_site_id and l.item_id = p_item_id
       and (p_location_id is null or l.location_id = p_location_id)
       and l.expires_on >= app.today()
       and l.qty_on_hand - l.qty_reserved > 0
     order by case when v_policy = 'FEFO' then l.expires_on end, l.received_at, l.id
       for update of l
  loop
    exit when v_left <= 0;
    v_take := least(v_left, v_lot.free);
    lot_id := v_lot.id;
    lot_code := v_lot.code;
    qty := v_take;
    expires_on := v_lot.expires_on;
    unit_cost_thb := v_lot.unit_cost_thb;
    return next;
    v_left := v_left - v_take;
  end loop;

  if v_left > 0 then
    raise exception 'insufficient_stock' using errcode = 'P0001',
      detail = json_build_object('item', v_item_code, 'required', p_qty,
                                 'available', app.usable_qty(p_site_id, p_item_id, p_location_id))::text;
  end if;
end $$;

-- pick_lots plus one negative movement of p_type per picked lot. Returns the picks with the
-- movement written for each. All or nothing: a shortage raises before any movement is written.
create function app.consume_lots(
  p_site_id uuid, p_item_id uuid, p_qty numeric, p_type public.movement_type,
  p_source_type text, p_source_id text, p_location_id uuid default null,
  p_note text default null, p_system_actor text default null
) returns table (lot_id uuid, lot_code text, qty numeric, unit_cost_thb numeric, value_thb numeric, movement_id bigint)
language plpgsql volatile set search_path = ''
as $$
declare
  v_pick record;
begin
  if p_type not in ('transfer_out', 'sale', 'waste') then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'consume_lots writes outgoing movements only';
  end if;
  for v_pick in select * from app.pick_lots(p_site_id, p_item_id, p_qty, p_location_id) loop
    lot_id := v_pick.lot_id;
    lot_code := v_pick.lot_code;
    qty := v_pick.qty;
    unit_cost_thb := v_pick.unit_cost_thb;
    value_thb := round(v_pick.qty * v_pick.unit_cost_thb, 4);
    movement_id := app.post_movement(v_pick.lot_id, p_type, -v_pick.qty, p_source_type, p_source_id,
                                     p_note, null, p_system_actor);
    return next;
  end loop;
end $$;

-- Helpers are internal: callable by the definer-owned commands only, never through the API.
revoke all on function
  app.lots_check_site(),
  app.apply_movement(),
  app.ledger_immutable(),
  app.utc_text(timestamptz),
  app.command_start(text, text, uuid, jsonb),
  app.command_finish(text, text, jsonb),
  app.create_lot(text, uuid, uuid, timestamptz, date, numeric, text, text),
  app.post_movement(uuid, public.movement_type, numeric, text, text, text, bigint, text),
  app.usable_qty(uuid, uuid, uuid),
  app.pick_lots(uuid, uuid, numeric, uuid),
  app.consume_lots(uuid, uuid, numeric, public.movement_type, text, text, uuid, text, text)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Commands
-- ---------------------------------------------------------------------------

-- Go-live stock (spec §9 "ยอดตั้งต้น"): create a lot at a location and post its opening_balance
-- movement at app.now(). Admin only; idempotent on p_idempotency_key. Returns
-- {"result": "ok" | "duplicate", "lot_id", "lot_code", "movement_id", "qty"}.
create function public.post_opening_balance(
  p_location_id uuid,
  p_item_id uuid,
  p_lot_code text,
  p_qty numeric,
  p_unit_cost_thb numeric,
  p_received_at timestamptz,
  p_expires_on date,
  p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_site uuid;
  v_prev jsonb;
  v_lot uuid;
  v_movement bigint;
  v_result jsonb;
  v_code text := btrim(p_lot_code);
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select site_id into v_site from public.locations where id = p_location_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'location';
  end if;
  perform app.require_site(v_site);

  -- received_at goes into the fingerprint through app.utc_text: to_jsonb(timestamptz) renders in
  -- the session TimeZone, which would make a replay from another TimeZone look like new input.
  v_prev := app.command_start('post_opening_balance', p_idempotency_key, v_site, jsonb_build_object(
    'location_id', p_location_id, 'item_id', p_item_id, 'lot_code', v_code, 'qty', p_qty,
    'unit_cost_thb', p_unit_cost_thb, 'received_at', app.utc_text(p_received_at), 'expires_on', p_expires_on));
  if v_prev is not null then
    return v_prev;
  end if;

  if p_qty is null or p_qty <= 0 or p_received_at is null or p_received_at > app.now() then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'qty must be positive and received_at not in the future';
  end if;
  v_lot := app.create_lot(v_code, p_location_id, p_item_id, p_received_at, p_expires_on, p_unit_cost_thb,
                          'opening_balance', p_idempotency_key);
  v_movement := app.post_movement(v_lot, 'opening_balance', p_qty, 'opening_balance', p_idempotency_key);

  -- Not written to audit_log: the movement itself records who posted it and when, and the
  -- command_log keeps the full request.
  v_result := jsonb_build_object('lot_id', v_lot, 'lot_code', v_code, 'movement_id', v_movement, 'qty', p_qty);
  return app.command_finish('post_opening_balance', p_idempotency_key, v_result);
end $$;

-- Manual correction of one lot (spec §6 "± ปรับยอด"): admin only, reason required, audited,
-- idempotent. Count variances go through the stock count approval flow (ticket 11) instead.
-- p_qty is the signed change in base units. Returns {"result", "lot_id", "movement_id", "qty", "qty_on_hand"}.
create function public.adjust_stock(p_lot_id uuid, p_qty numeric, p_reason text, p_idempotency_key text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_lot public.lots%rowtype;
  v_prev jsonb;
  v_movement bigint;
  v_result jsonb;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  select * into v_lot from public.lots where id = p_lot_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'lot';
  end if;
  perform app.require_site(v_lot.site_id);

  v_prev := app.command_start('adjust_stock', p_idempotency_key, v_lot.site_id,
    jsonb_build_object('lot_id', p_lot_id, 'qty', p_qty, 'reason', btrim(p_reason)));
  if v_prev is not null then
    return v_prev;
  end if;

  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_qty is null or p_qty = 0 then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'adjustment must be non-zero';
  end if;
  v_movement := app.post_movement(p_lot_id, 'adjustment', p_qty, 'adjustment', p_idempotency_key, btrim(p_reason));

  v_result := jsonb_build_object('lot_id', p_lot_id, 'movement_id', v_movement, 'qty', p_qty,
    'qty_on_hand', (select qty_on_hand from public.lots where id = p_lot_id));
  perform app.audit('adjust', 'lot', v_lot.code, btrim(p_reason),
    jsonb_build_object('qty_on_hand', v_lot.qty_on_hand), v_result, v_lot.site_id);
  return app.command_finish('adjust_stock', p_idempotency_key, v_result);
end $$;

revoke all on function
  public.post_opening_balance(uuid, uuid, text, numeric, numeric, timestamptz, date, text),
  public.adjust_stock(uuid, numeric, text, text)
from public, anon;
grant execute on function
  public.post_opening_balance(uuid, uuid, text, numeric, numeric, timestamptz, date, text),
  public.adjust_stock(uuid, numeric, text, text)
to authenticated;
