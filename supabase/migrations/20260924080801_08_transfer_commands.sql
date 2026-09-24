-- 08 branch replenishment commands.
--
--   submit_replenishment_request  branch manager asks the warehouse for stock        (audited)
--   approve_replenishment_request warehouse approves, optionally changing quantities (audited)
--   reject_replenishment_request  warehouse rejects with a reason                    (audited)
--   transfer_pick_preview         the lots ship_transfer would pick now (read only)
--   ship_transfer                 pick lots (FEFO/FIFO, expired skipped) and write transfer_out;
--                                 the stock is now in transit                       (idempotent)
--   receive_transfer              branch confirms quantities; transfer_in into new branch lots;
--                                 a shortfall becomes a discrepancy under investigation (idempotent)
--   resolve_transfer_discrepancy  warehouse closes an investigation with its finding (audited)
--
-- Ship and receive are not written to audit_log: their movements and the command_log already
-- record who did what and when (as post_opening_balance, ticket 04).

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Next RQ-YYMM-NNN / TR-YYMM-NNN for the current Bangkok month. Serialised per table so two
-- documents never share a code.
create function app.next_request_code() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_prefix text := 'RQ-' || to_char(app.today(), 'YYMM') || '-';
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.replenishment_requests.code'));
  select coalesce(max(substring(code from length(v_prefix) + 1)::integer), 0) + 1 into v_next
    from public.replenishment_requests
   where starts_with(code, v_prefix) and substring(code from length(v_prefix) + 1) ~ '^[0-9]+$';
  return v_prefix || lpad(v_next::text, 3, '0');
end $$;

create function app.next_transfer_code() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_prefix text := 'TR-' || to_char(app.today(), 'YYMM') || '-';
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.transfers.code'));
  select coalesce(max(substring(code from length(v_prefix) + 1)::integer), 0) + 1 into v_next
    from public.transfers
   where starts_with(code, v_prefix) and substring(code from length(v_prefix) + 1) ~ '^[0-9]+$';
  return v_prefix || lpad(v_next::text, 3, '0');
end $$;

-- The request with its lines, for audit before/after.
create function app.replenishment_json(p_request_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
           'code', r.code, 'status', r.status,
           'site', (select s.code from public.sites s where s.id = r.site_id),
           'note', r.note, 'needed_on', r.needed_on, 'approval_note', r.approval_note,
           'rejection_reason', r.rejection_reason,
           'lines', coalesce(
             (select jsonb_agg(jsonb_build_object('line_no', l.line_no, 'item', i.code, 'qty_requested', l.qty_requested,
                                                  'qty_approved', l.qty_approved) order by l.line_no)
                from public.replenishment_request_lines l join public.items i on i.id = l.item_id
               where l.request_id = r.id), '[]'::jsonb))
    from public.replenishment_requests r where r.id = p_request_id
$$;

-- Locks and returns a request (not_found for an unknown id). Callers check site access.
create function app.lock_request(p_request_id uuid) returns public.replenishment_requests
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_rq public.replenishment_requests;
begin
  select * into v_rq from public.replenishment_requests where id = p_request_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'replenishment request ' || coalesce(p_request_id::text, 'null');
  end if;
  return v_rq;
end $$;

-- Where received stock of an item goes at a branch when the receiver does not choose: the
-- location of the item's most recent lot there, else the branch's first active location by code.
create function app.default_receive_location(p_site_id uuid, p_item_id uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select l.location_id from public.lots l join public.locations loc on loc.id = l.location_id and loc.is_active
      where l.site_id = p_site_id and l.item_id = p_item_id
      order by l.received_at desc, l.created_at desc limit 1),
    (select loc.id from public.locations loc where loc.site_id = p_site_id and loc.is_active order by loc.code limit 1))
$$;

revoke all on function app.next_request_code(), app.next_transfer_code(), app.replenishment_json(uuid),
  app.lock_request(uuid), app.default_receive_location(uuid, uuid)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------

-- A branch manager asks the central warehouse for stock. p_lines is a JSON array of
--   { "item_id": uuid, "qty": number, "unit": text|null, "note": text|null }
-- where unit defaults to the item's base unit and is converted with public.to_base; each item
-- at most once. Idempotent on p_idempotency_key (a double-submitted form creates one request).
-- Returns {"result", "request_id", "code", "status"}.
create function public.submit_replenishment_request(
  p_site_id uuid,
  p_lines jsonb,
  p_note text,
  p_needed_on date,
  p_idempotency_key text
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_site public.sites;
  v_central uuid;
  v_prev jsonb;
  v_id uuid;
  v_code text;
  v_line jsonb;
  v_no integer := 0;
  v_item public.items;
  v_qty numeric;
  v_unit text;
  v_result jsonb;
begin
  perform app.require_role(array['branch_manager']::public.app_role[]);
  select * into v_site from public.sites where id = p_site_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'site';
  end if;
  perform app.require_site(v_site.id);

  v_prev := app.command_start('submit_replenishment_request', p_idempotency_key, v_site.id, jsonb_build_object(
    'site_id', p_site_id, 'lines', p_lines, 'note', nullif(btrim(p_note), ''), 'needed_on', p_needed_on));
  if v_prev is not null then
    return v_prev;
  end if;

  -- spec §11.3 assumption: distribution is central → branch only.
  if v_site.type <> 'branch' or not v_site.is_active then
    raise exception 'request_site_not_branch' using errcode = 'P0001', hint = v_site.code;
  end if;
  select id into v_central from public.sites where type = 'central' and is_active;
  if v_central is null then
    raise exception 'not_found' using errcode = 'P0001', hint = 'central warehouse';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'request_empty' using errcode = 'P0001';
  end if;
  if p_needed_on is not null and p_needed_on < app.today() then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'needed_on is in the past';
  end if;

  v_code := app.next_request_code();
  insert into public.replenishment_requests (code, site_id, from_site_id, status, note, needed_on,
                                             requested_by, requested_at, created_at)
  values (v_code, v_site.id, v_central, 'submitted', nullif(btrim(p_note), ''), p_needed_on,
          auth.uid(), app.now(), app.now())
  returning id into v_id;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_no := v_no + 1;
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no;
    end if;
    select * into v_item from public.items
     where id = case when (v_line->>'item_id') ~* '^[0-9a-f-]{36}$' then (v_line->>'item_id')::uuid end;
    if not found then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no || ': item';
    end if;
    if not v_item.is_active then
      raise exception 'item_inactive' using errcode = 'P0001', hint = v_item.code;
    end if;
    if exists (select 1 from public.replenishment_request_lines where request_id = v_id and item_id = v_item.id) then
      raise exception 'duplicate_item' using errcode = 'P0001', hint = v_item.code;
    end if;
    v_qty := app.to_numeric(v_line->>'qty');
    v_unit := coalesce(nullif(btrim(v_line->>'unit'), ''), v_item.base_unit::text);
    if v_qty is null or v_qty <= 0 then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no || ': qty';
    end if;
    v_qty := public.to_base(v_item.id, v_qty, v_unit); -- unknown_unit for a unit the item does not have
    if v_qty <= 0 then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no || ': qty';
    end if;
    insert into public.replenishment_request_lines (request_id, line_no, item_id, qty_requested, note)
    values (v_id, v_no, v_item.id, v_qty, nullif(btrim(v_line->>'note'), ''));
  end loop;

  perform app.audit('submit', 'replenishment_request', v_code, nullif(btrim(p_note), ''), null,
                    app.replenishment_json(v_id), v_site.id);
  v_result := jsonb_build_object('request_id', v_id, 'code', v_code, 'status', 'submitted');
  return app.command_finish('submit_replenishment_request', p_idempotency_key, v_result);
end $$;

-- The warehouse approves a submitted request. p_lines (optional) changes approved quantities:
--   [{ "item_id": uuid, "qty_approved": number }]   base units; 0 drops the line
-- Lines not listed are approved as requested. Changing any quantity needs a note for the
-- branch (reason_required). At least one line must stay above 0.
create function public.approve_replenishment_request(p_request_id uuid, p_lines jsonb default null, p_note text default null)
returns public.replenishment_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_rq public.replenishment_requests;
  v_before jsonb;
  v_line jsonb;
  v_qty numeric;
  v_changed boolean := false;
begin
  perform app.require_role(array['warehouse_staff']::public.app_role[]);
  v_rq := app.lock_request(p_request_id);
  perform app.require_site(v_rq.from_site_id);
  if v_rq.status <> 'submitted' then
    raise exception 'request_not_pending' using errcode = 'P0001', hint = v_rq.status::text;
  end if;
  if p_lines is not null and jsonb_typeof(p_lines) <> 'array' then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'lines';
  end if;
  v_before := app.replenishment_json(v_rq.id);

  update public.replenishment_request_lines set qty_approved = qty_requested where request_id = v_rq.id;
  for v_line in select value from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_qty := app.to_numeric(v_line->>'qty_approved');
    if v_qty is null or v_qty < 0 then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'qty_approved';
    end if;
    update public.replenishment_request_lines set qty_approved = round(v_qty, 4)
     where request_id = v_rq.id and item_id::text = v_line->>'item_id';
    if not found then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'item not on request';
    end if;
  end loop;

  select bool_or(qty_approved <> qty_requested) into v_changed
    from public.replenishment_request_lines where request_id = v_rq.id;
  if v_changed and nullif(btrim(p_note), '') is null then
    raise exception 'reason_required' using errcode = 'P0001', hint = 'approved quantities differ from the request';
  end if;
  if not exists (select 1 from public.replenishment_request_lines where request_id = v_rq.id and qty_approved > 0) then
    raise exception 'request_empty' using errcode = 'P0001';
  end if;

  update public.replenishment_requests
     set status = 'approved', approved_by = auth.uid(), approved_at = app.now(), approval_note = nullif(btrim(p_note), '')
   where id = v_rq.id;
  perform app.audit('approve', 'replenishment_request', v_rq.code, nullif(btrim(p_note), ''), v_before,
                    app.replenishment_json(v_rq.id), v_rq.site_id);
  return 'approved';
end $$;

-- The warehouse turns a request down, with a reason, before it ships (submitted or approved).
create function public.reject_replenishment_request(p_request_id uuid, p_reason text)
returns public.replenishment_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_rq public.replenishment_requests;
  v_before jsonb;
begin
  perform app.require_role(array['warehouse_staff']::public.app_role[]);
  v_rq := app.lock_request(p_request_id);
  perform app.require_site(v_rq.from_site_id);
  if v_rq.status not in ('submitted', 'approved') then
    raise exception 'request_closed' using errcode = 'P0001', hint = v_rq.status::text;
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  v_before := app.replenishment_json(v_rq.id);
  update public.replenishment_requests
     set status = 'rejected', rejected_by = auth.uid(), rejected_at = app.now(), rejection_reason = btrim(p_reason)
   where id = v_rq.id;
  perform app.audit('reject', 'replenishment_request', v_rq.code, btrim(p_reason), v_before,
                    app.replenishment_json(v_rq.id), v_rq.site_id);
  return 'rejected';
end $$;

-- ---------------------------------------------------------------------------
-- Picking and shipping
-- ---------------------------------------------------------------------------

-- The lots ship_transfer would pick for each line if it ran now, from the same picker
-- (app.pick_lots), for the warehouse's pick list. Quantities are the approved ones, or the
-- requested ones while the request awaits approval. A line the warehouse cannot cover returns
-- one row with is_short and the usable quantity instead of lots. Moves no stock; the picker's
-- row locks last only for this call.
create function public.transfer_pick_preview(p_request_id uuid)
returns table (
  line_no integer, item_id uuid, item_code text, qty_required numeric, pick_no integer,
  lot_id uuid, lot_code text, location_code text, expires_on date, qty numeric,
  usable_qty numeric, is_short boolean
)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_rq public.replenishment_requests;
  v_line record;
  v_pick record;
begin
  perform app.require_role(array['warehouse_staff']::public.app_role[]);
  select * into v_rq from public.replenishment_requests r where r.id = p_request_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform app.require_site(v_rq.from_site_id);
  if v_rq.status not in ('submitted', 'approved') then
    return;
  end if;

  for v_line in
    select l.line_no, l.item_id, i.code as item_code, coalesce(l.qty_approved, l.qty_requested) as qty
      from public.replenishment_request_lines l join public.items i on i.id = l.item_id
     where l.request_id = v_rq.id and coalesce(l.qty_approved, l.qty_requested) > 0
     order by l.line_no
  loop
    line_no := v_line.line_no;
    item_id := v_line.item_id;
    item_code := v_line.item_code;
    qty_required := v_line.qty;
    usable_qty := app.usable_qty(v_rq.from_site_id, v_line.item_id);
    begin
      for v_pick in
        select p.lot_id, p.lot_code, p.qty, p.expires_on, loc.code as location_code, p.n
          from app.pick_lots(v_rq.from_site_id, v_line.item_id, v_line.qty) with ordinality
               as p(lot_id, lot_code, qty, expires_on, unit_cost_thb, n)
          join public.lots lot on lot.id = p.lot_id
          join public.locations loc on loc.id = lot.location_id
         order by p.n
      loop
        pick_no := v_pick.n;
        lot_id := v_pick.lot_id;
        lot_code := v_pick.lot_code;
        location_code := v_pick.location_code;
        expires_on := v_pick.expires_on;
        qty := v_pick.qty;
        is_short := false;
        return next;
      end loop;
    exception when others then
      if sqlerrm <> 'insufficient_stock' then
        raise;
      end if;
      pick_no := null;
      lot_id := null;
      lot_code := null;
      location_code := null;
      expires_on := null;
      qty := null;
      is_short := true;
      return next;
    end;
  end loop;
end $$;

-- Ship an approved request: pick every approved line's lots at the warehouse by the item's lot
-- policy (app.consume_lots: FEFO/FIFO, expired lots skipped, lots locked, all or nothing), write
-- one transfer_out movement per lot, and record the transfer with its lot picks. The stock is
-- then in transit: in neither the warehouse's nor the branch's balance. Idempotent on
-- p_idempotency_key. Returns
--   {"result", "transfer_id", "transfer_code", "request_id", "request_code", "status",
--    "lines": [{"item", "qty", "picks": [{"lot", "qty", "expires_on"}]}]}
create function public.ship_transfer(p_request_id uuid, p_idempotency_key text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_rq public.replenishment_requests;
  v_prev jsonb;
  v_transfer_id uuid;
  v_code text;
  v_line record;
  v_tline_id uuid;
  v_pick record;
  v_no integer := 0;
  v_lines jsonb := '[]'::jsonb;
  v_picks jsonb;
  v_result jsonb;
begin
  perform app.require_role(array['warehouse_staff']::public.app_role[]);
  v_rq := app.lock_request(p_request_id);
  perform app.require_site(v_rq.from_site_id);

  v_prev := app.command_start('ship_transfer', p_idempotency_key, v_rq.from_site_id,
                              jsonb_build_object('request_id', p_request_id));
  if v_prev is not null then
    return v_prev;
  end if;
  if v_rq.status <> 'approved' then
    raise exception 'request_not_approved' using errcode = 'P0001', hint = v_rq.status::text;
  end if;

  v_code := app.next_transfer_code();
  insert into public.transfers (code, request_id, from_site_id, to_site_id, status, shipped_by, shipped_at, created_at)
  values (v_code, v_rq.id, v_rq.from_site_id, v_rq.site_id, 'in_transit', auth.uid(), app.now(), app.now())
  returning id into v_transfer_id;

  for v_line in
    select l.item_id, l.qty_approved, i.code as item_code
      from public.replenishment_request_lines l join public.items i on i.id = l.item_id
     where l.request_id = v_rq.id and l.qty_approved > 0
     order by l.line_no
  loop
    v_no := v_no + 1;
    insert into public.transfer_lines (transfer_id, line_no, item_id, qty_shipped)
    values (v_transfer_id, v_no, v_line.item_id, v_line.qty_approved)
    returning id into v_tline_id;

    v_picks := '[]'::jsonb;
    for v_pick in
      select c.lot_id, c.lot_code, c.qty, c.unit_cost_thb, c.movement_id, c.n, lot.expires_on, loc.code as location_code
        from app.consume_lots(v_rq.from_site_id, v_line.item_id, v_line.qty_approved, 'transfer_out',
                              'transfer', v_code) with ordinality
             as c(lot_id, lot_code, qty, unit_cost_thb, value_thb, movement_id, n)
        join public.lots lot on lot.id = c.lot_id
        join public.locations loc on loc.id = lot.location_id
       order by c.n
    loop
      insert into public.transfer_lot_picks (transfer_id, transfer_line_id, pick_no, source_lot_id, source_lot_code,
                                             source_location_code, expires_on, unit_cost_thb, qty, out_movement_id)
      values (v_transfer_id, v_tline_id, v_pick.n, v_pick.lot_id, v_pick.lot_code, v_pick.location_code,
              v_pick.expires_on, v_pick.unit_cost_thb, v_pick.qty, v_pick.movement_id);
      v_picks := v_picks || jsonb_build_object('lot', v_pick.lot_code, 'qty', v_pick.qty, 'expires_on', v_pick.expires_on);
    end loop;
    v_lines := v_lines || jsonb_build_object('item', v_line.item_code, 'qty', v_line.qty_approved, 'picks', v_picks);
  end loop;
  if v_no = 0 then
    raise exception 'request_empty' using errcode = 'P0001';
  end if;

  update public.replenishment_requests set status = 'shipped' where id = v_rq.id;
  v_result := jsonb_build_object('transfer_id', v_transfer_id, 'transfer_code', v_code, 'request_id', v_rq.id,
                                 'request_code', v_rq.code, 'status', 'in_transit', 'lines', v_lines);
  return app.command_finish('ship_transfer', p_idempotency_key, v_result);
end $$;

-- ---------------------------------------------------------------------------
-- Receiving
-- ---------------------------------------------------------------------------

-- The branch confirms what arrived. p_lines has one entry per transfer line:
--   { "item_id": uuid, "qty_received": number, "note": text|null, "location_id": uuid|null }
-- in base units, 0 ≤ qty_received ≤ shipped (more than shipped: transfer_over_receipt). A line
-- received short needs a note (discrepancy_note_required) and becomes a transfer discrepancy
-- under investigation. Each shipped lot becomes a branch lot "<transfer>-<source lot>" with the
-- source lot's expiry, cost and receipt date (so FIFO keeps the stock's real age), filled with a
-- transfer_in movement; the received quantity fills the picks in pick order, so a shortfall is
-- taken from the last lots picked. location_id defaults to app.default_receive_location.
-- Idempotent on p_idempotency_key. Returns
--   {"result", "transfer_id", "transfer_code", "status",
--    "lines": [{"item", "qty_shipped", "qty_received", "lots": [{"lot", "from_lot", "qty"}]}],
--    "discrepancies": [{"item", "qty_shipped", "qty_received", "qty_diff", "value_thb", "status"}]}
create function public.receive_transfer(
  p_transfer_id uuid,
  p_lines jsonb,
  p_idempotency_key text,
  p_note text default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_t public.transfers;
  v_prev jsonb;
  v_line record;
  v_in jsonb;
  v_qty numeric;
  v_note text;
  v_loc uuid;
  v_left numeric;
  v_pick record;
  v_take numeric;
  v_lot uuid;
  v_lot_code text;
  v_movement bigint;
  v_value numeric;
  v_lots jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_disc jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  perform app.require_role(array['branch_manager', 'branch_staff']::public.app_role[]);
  select * into v_t from public.transfers where id = p_transfer_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'transfer ' || coalesce(p_transfer_id::text, 'null');
  end if;
  perform app.require_site(v_t.to_site_id);

  v_prev := app.command_start('receive_transfer', p_idempotency_key, v_t.to_site_id, jsonb_build_object(
    'transfer_id', p_transfer_id, 'lines', p_lines, 'note', nullif(btrim(p_note), '')));
  if v_prev is not null then
    return v_prev;
  end if;
  if v_t.status <> 'in_transit' then
    raise exception 'transfer_not_in_transit' using errcode = 'P0001', hint = v_t.status::text;
  end if;

  -- Exactly one input per transfer line, and nothing else.
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or exists (select 1 from jsonb_array_elements(p_lines) e where jsonb_typeof(e) <> 'object')
     or (select count(*) from jsonb_array_elements(p_lines))
        <> (select count(distinct e->>'item_id') from jsonb_array_elements(p_lines) e)
     or exists (select 1 from jsonb_array_elements(p_lines) e
                 where not exists (select 1 from public.transfer_lines l
                                    where l.transfer_id = v_t.id and l.item_id::text = e->>'item_id')) then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'one entry per transfer line';
  end if;

  for v_line in
    select l.id, l.item_id, l.qty_shipped, i.code as item_code
      from public.transfer_lines l join public.items i on i.id = l.item_id
     where l.transfer_id = v_t.id
     order by l.line_no
  loop
    select e into v_in from jsonb_array_elements(p_lines) e where e->>'item_id' = v_line.item_id::text;
    if v_in is null then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'missing line ' || v_line.item_code;
    end if;
    v_qty := round(app.to_numeric(v_in->>'qty_received'), 4);
    if v_qty is null or v_qty < 0 then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'qty_received ' || v_line.item_code;
    end if;
    if v_qty > v_line.qty_shipped then
      raise exception 'transfer_over_receipt' using errcode = 'P0001', hint = v_line.item_code;
    end if;
    v_note := nullif(btrim(v_in->>'note'), '');
    if v_qty < v_line.qty_shipped and v_note is null then
      raise exception 'discrepancy_note_required' using errcode = 'P0001', hint = v_line.item_code;
    end if;

    if nullif(btrim(v_in->>'location_id'), '') is not null then
      select loc.id into v_loc from public.locations loc
       where loc.id::text = btrim(v_in->>'location_id') and loc.site_id = v_t.to_site_id and loc.is_active;
      if not found then
        raise exception 'invalid_input' using errcode = 'P0001', hint = 'location ' || v_line.item_code;
      end if;
    else
      v_loc := app.default_receive_location(v_t.to_site_id, v_line.item_id);
      if v_loc is null then
        raise exception 'not_found' using errcode = 'P0001', hint = 'no active location at the branch';
      end if;
    end if;

    v_left := v_qty;
    v_lots := '[]'::jsonb;
    for v_pick in
      select p.id, p.source_lot_id, p.source_lot_code, p.expires_on, p.unit_cost_thb, p.qty, src.received_at
        from public.transfer_lot_picks p join public.lots src on src.id = p.source_lot_id
       where p.transfer_line_id = v_line.id
       order by p.pick_no
         for update of p
    loop
      v_take := least(v_left, v_pick.qty);
      if v_take > 0 then
        v_lot_code := v_t.code || '-' || v_pick.source_lot_code;
        v_lot := app.create_lot(v_lot_code, v_loc, v_line.item_id, v_pick.received_at, v_pick.expires_on,
                                v_pick.unit_cost_thb, 'transfer', v_t.code);
        v_movement := app.post_movement(v_lot, 'transfer_in', v_take, 'transfer', v_t.code, v_note);
        update public.transfer_lot_picks set qty_received = v_take, dest_lot_id = v_lot, in_movement_id = v_movement
         where id = v_pick.id;
        v_lots := v_lots || jsonb_build_object('lot', v_lot_code, 'from_lot', v_pick.source_lot_code, 'qty', v_take);
      else
        update public.transfer_lot_picks set qty_received = 0 where id = v_pick.id;
      end if;
      v_left := v_left - v_take;
    end loop;

    update public.transfer_lines set qty_received = v_qty, receive_note = v_note where id = v_line.id;
    v_lines := v_lines || jsonb_build_object('item', v_line.item_code, 'qty_shipped', v_line.qty_shipped,
                                             'qty_received', v_qty, 'lots', v_lots);

    if v_qty < v_line.qty_shipped then
      select round(coalesce(sum((p.qty - p.qty_received) * p.unit_cost_thb), 0), 4) into v_value
        from public.transfer_lot_picks p where p.transfer_line_id = v_line.id;
      insert into public.transfer_discrepancies (transfer_id, transfer_line_id, item_id, qty_shipped, qty_received,
                                                 value_thb, status, note, reported_by, reported_at)
      values (v_t.id, v_line.id, v_line.item_id, v_line.qty_shipped, v_qty, v_value, 'under_investigation',
              v_note, auth.uid(), app.now());
      v_disc := v_disc || jsonb_build_object('item', v_line.item_code, 'qty_shipped', v_line.qty_shipped,
                                             'qty_received', v_qty, 'qty_diff', v_line.qty_shipped - v_qty,
                                             'value_thb', v_value, 'status', 'under_investigation');
    end if;
  end loop;

  update public.transfers
     set status = 'received', received_by = auth.uid(), received_at = app.now(), receive_note = nullif(btrim(p_note), '')
   where id = v_t.id;
  update public.replenishment_requests set status = 'received' where id = v_t.request_id;

  v_result := jsonb_build_object('transfer_id', v_t.id, 'transfer_code', v_t.code, 'status', 'received',
                                 'lines', v_lines, 'discrepancies', v_disc);
  return app.command_finish('receive_transfer', p_idempotency_key, v_result);
end $$;

-- The warehouse records the outcome of an investigation (e.g. "ถุงรั่วระหว่างขนส่ง แจ้งผู้ขนส่งแล้ว").
-- Moves no stock: the missing quantity already left the warehouse on shipping. Recording it as
-- waste or recovering it is a separate document.
create function public.resolve_transfer_discrepancy(p_discrepancy_id uuid, p_resolution text)
returns public.discrepancy_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_d public.transfer_discrepancies;
  v_t public.transfers;
  v_item text;
begin
  perform app.require_role(array['warehouse_staff']::public.app_role[]);
  select * into v_d from public.transfer_discrepancies where id = p_discrepancy_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'discrepancy';
  end if;
  select * into v_t from public.transfers where id = v_d.transfer_id;
  perform app.require_site(v_t.from_site_id);
  if v_d.status <> 'under_investigation' then
    raise exception 'discrepancy_resolved' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_resolution), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select code into v_item from public.items where id = v_d.item_id;
  update public.transfer_discrepancies
     set status = 'resolved', resolved_by = auth.uid(), resolved_at = app.now(), resolution = btrim(p_resolution)
   where id = v_d.id;
  perform app.audit('resolve', 'transfer_discrepancy', v_t.code || '/' || v_item, btrim(p_resolution),
                    jsonb_build_object('status', v_d.status, 'qty_diff', v_d.qty_diff),
                    jsonb_build_object('status', 'resolved', 'qty_diff', v_d.qty_diff), v_t.to_site_id);
  return 'resolved';
end $$;

-- ---------------------------------------------------------------------------
-- Names for the screens (app_users and other sites are not readable by most roles)
-- ---------------------------------------------------------------------------

-- People named on the requests, transfers and discrepancies the caller can see.
create function public.transfer_actor_names() returns table (user_id uuid, name_th text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.name_th
    from public.app_users u
   where u.id in (
     select unnest(array[r.requested_by, r.approved_by, r.rejected_by])
       from public.replenishment_requests r
      where app.can_access_site(r.site_id) or app.can_access_site(r.from_site_id)
     union
     select unnest(array[t.shipped_by, t.received_by, d.reported_by, d.resolved_by])
       from public.transfers t left join public.transfer_discrepancies d on d.transfer_id = t.id
      where app.can_access_site(t.to_site_id) or app.can_access_site(t.from_site_id))
$$;

-- Sites at either end of the requests the caller can see (a warehouse user sees the branch
-- names; a branch user sees the warehouse's name).
create function public.transfer_site_names() returns table (site_id uuid, code text, name_th text, type public.site_type)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.code, s.name_th, s.type
    from public.sites s
   where s.id in (
     select unnest(array[r.site_id, r.from_site_id])
       from public.replenishment_requests r
      where app.can_access_site(r.site_id) or app.can_access_site(r.from_site_id))
$$;

revoke all on function
  public.submit_replenishment_request(uuid, jsonb, text, date, text),
  public.approve_replenishment_request(uuid, jsonb, text),
  public.reject_replenishment_request(uuid, text),
  public.transfer_pick_preview(uuid),
  public.ship_transfer(uuid, text),
  public.receive_transfer(uuid, jsonb, text, text),
  public.resolve_transfer_discrepancy(uuid, text),
  public.transfer_actor_names(),
  public.transfer_site_names()
from public, anon;
grant execute on function
  public.submit_replenishment_request(uuid, jsonb, text, date, text),
  public.approve_replenishment_request(uuid, jsonb, text),
  public.reject_replenishment_request(uuid, text),
  public.transfer_pick_preview(uuid),
  public.ship_transfer(uuid, text),
  public.receive_transfer(uuid, jsonb, text, text),
  public.resolve_transfer_discrepancy(uuid, text),
  public.transfer_actor_names(),
  public.transfer_site_names()
to authenticated;
