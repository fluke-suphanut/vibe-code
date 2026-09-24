-- 05 suppliers, supplier prices, purchase orders and their approval.
--
-- A purchase order (PO) is written by a purchasing manager as a draft, submitted for
-- approval, approved or rejected (with a reason) by an approver, and only once approved
-- can it be sent to the supplier (spec §4.3, §8.1). With separation of duties on (the
-- default, spec §11.4 assumption) nobody may approve or reject a PO they created, last
-- edited or submitted. Every status change is written to audit_log.
--
-- Lines keep the purchase unit the buyer typed ("ลัง 12 กล่อง"), the conversion factor at
-- the time (a factor can change later) and the resulting quantity in base units, which is
-- what receiving (ticket 07) compares against. Prices are THB per purchase unit, excluding
-- tax and shipping.

create type public.po_status as enum (
  'draft', 'pending_approval', 'approved', 'rejected', 'sent', 'partially_received', 'received', 'cancelled'
);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]*$'),
  name_th text not null check (btrim(name_th) <> ''),
  contact text,
  lead_time_days integer not null default 1 check (lead_time_days >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The agreed price of one purchase unit of an item from a supplier. A new PO line starts
-- from this price; the buyer may change it on the line.
create table public.supplier_prices (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  item_id uuid not null references public.items (id),
  -- The item's base-unit code or one of its item_units labels (checked with to_base on write).
  purchase_unit text not null check (btrim(purchase_unit) = purchase_unit and purchase_unit <> ''),
  price_thb numeric(18,4) not null check (price_thb >= 0),
  -- In purchase units.
  min_order_qty numeric(18,4) not null default 0 check (min_order_qty >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, item_id, purchase_unit)
);
-- The unique index serves supplier_id; item_id needs its own.
create index supplier_prices_item_id on public.supplier_prices (item_id);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  -- PO-YYMM-NNN, numbered per Bangkok calendar month.
  code text not null unique,
  site_id uuid not null references public.sites (id),
  supplier_id uuid not null references public.suppliers (id),
  status public.po_status not null default 'draft',
  reason text not null check (btrim(reason) <> ''),
  expected_on date,
  created_by uuid not null references public.app_users (id),
  created_at timestamptz not null default now(),
  updated_by uuid not null references public.app_users (id),
  updated_at timestamptz not null default now(),
  submitted_by uuid references public.app_users (id),
  submitted_at timestamptz,
  approved_by uuid references public.app_users (id),
  approved_at timestamptz,
  approval_note text,
  -- The latest rejection; kept when a rejected PO is revised back to draft.
  rejected_by uuid references public.app_users (id),
  rejected_at timestamptz,
  rejection_reason text,
  sent_by uuid references public.app_users (id),
  sent_at timestamptz,
  constraint purchase_orders_submitted check (
    status in ('draft', 'cancelled') or (submitted_by is not null and submitted_at is not null)),
  constraint purchase_orders_approved check (
    status not in ('approved', 'sent', 'partially_received', 'received') or (approved_by is not null and approved_at is not null)),
  constraint purchase_orders_rejected check (
    status <> 'rejected' or (rejected_by is not null and rejected_at is not null and btrim(rejection_reason) <> '')),
  constraint purchase_orders_sent check (status <> 'sent' or (sent_by is not null and sent_at is not null))
);
create index purchase_orders_site_id on public.purchase_orders (site_id);
create index purchase_orders_supplier_id on public.purchase_orders (supplier_id);
create index purchase_orders_status on public.purchase_orders (status);
create index purchase_orders_created_by on public.purchase_orders (created_by);
create index purchase_orders_updated_by on public.purchase_orders (updated_by);
create index purchase_orders_submitted_by on public.purchase_orders (submitted_by);
create index purchase_orders_approved_by on public.purchase_orders (approved_by);
create index purchase_orders_rejected_by on public.purchase_orders (rejected_by);
create index purchase_orders_sent_by on public.purchase_orders (sent_by);

create table public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders (id) on delete cascade,
  line_no integer not null check (line_no > 0),
  item_id uuid not null references public.items (id),
  -- In purchase units, as ordered.
  qty numeric(18,4) not null check (qty > 0),
  purchase_unit text not null,
  -- Base units in one purchase unit when the line was written.
  unit_to_base numeric(18,4) not null check (unit_to_base > 0),
  qty_base numeric(18,4) not null check (qty_base > 0),
  -- THB per purchase unit, excluding tax and shipping.
  unit_price_thb numeric(18,4) not null check (unit_price_thb >= 0),
  amount_thb numeric(18,4) generated always as (round(qty * unit_price_thb, 4)) stored,
  note text,
  unique (po_id, line_no)
);
-- The unique index serves po_id.
create index purchase_order_lines_item_id on public.purchase_order_lines (item_id);

-- Purchasing rules still pending confirmation (spec §11), kept configurable. One row.
create table public.purchasing_settings (
  id boolean primary key default true check (id),
  -- §11.4: a creator/editor/submitter cannot approve or reject their own PO.
  separation_of_duties boolean not null default true,
  -- §11.3: suppliers deliver to the central warehouse only, so POs are for the central site.
  allow_branch_po boolean not null default false,
  updated_by uuid references public.app_users (id),
  updated_at timestamptz not null default now()
);
create index purchasing_settings_updated_by on public.purchasing_settings (updated_by);
insert into public.purchasing_settings default values;

-- ---------------------------------------------------------------------------
-- Reads. Writes go only through the command functions below.
--   suppliers: every signed-in user (names appear on receiving and lots)
--   prices, POs and lines: purchasing, approvers, warehouse, executives and admins,
--   POs limited to the sites the caller can access
-- ---------------------------------------------------------------------------

create function app.can_read_purchasing() returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_any_role(array['admin', 'purchasing_manager', 'approver', 'warehouse_staff', 'executive']::public.app_role[])
$$;
revoke all on function app.can_read_purchasing() from public, anon;
grant execute on function app.can_read_purchasing() to authenticated, service_role;

revoke all on public.suppliers, public.supplier_prices, public.purchase_orders, public.purchase_order_lines,
  public.purchasing_settings from anon, authenticated;
grant select on public.suppliers, public.supplier_prices, public.purchase_orders, public.purchase_order_lines,
  public.purchasing_settings to authenticated;

alter table public.suppliers enable row level security;
alter table public.supplier_prices enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.purchasing_settings enable row level security;

create policy suppliers_select on public.suppliers for select to authenticated using (true);
create policy supplier_prices_select on public.supplier_prices for select to authenticated
  using ((select app.can_read_purchasing()));
create policy purchase_orders_select on public.purchase_orders for select to authenticated
  using ((select app.can_read_purchasing()) and app.can_access_site(site_id));
-- A line is visible exactly when its PO is (the subquery runs under the PO policy).
create policy purchase_order_lines_select on public.purchase_order_lines for select to authenticated
  using (exists (select 1 from public.purchase_orders p where p.id = po_id));
create policy purchasing_settings_select on public.purchasing_settings for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Finite numeric from user input, or null when it is not one (so commands raise invalid_input
-- instead of a cast error, and 'NaN' / 'Infinity' never pass a "> 0" check).
create function app.to_numeric(p_value text) returns numeric
language plpgsql immutable set search_path = ''
as $$
declare
  v numeric;
begin
  v := nullif(btrim(p_value), '')::numeric;
  if v::text in ('NaN', 'Infinity', '-Infinity') then
    return null;
  end if;
  return v;
exception when others then
  return null;
end $$;

create function app.supplier_json(p_supplier_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(s) - 'created_at' - 'updated_at'
         || jsonb_build_object('prices', coalesce(
              (select jsonb_agg(jsonb_build_object('item', i.code, 'purchase_unit', p.purchase_unit,
                                                   'price_thb', p.price_thb, 'min_order_qty', p.min_order_qty)
                                order by i.code, p.purchase_unit)
                 from public.supplier_prices p join public.items i on i.id = p.item_id
                where p.supplier_id = s.id), '[]'::jsonb))
    from public.suppliers s where s.id = p_supplier_id
$$;

create function app.po_json(p_po_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select to_jsonb(po) - 'created_at' - 'updated_at'
         || jsonb_build_object(
              'supplier', (select s.code from public.suppliers s where s.id = po.supplier_id),
              'total_thb', (select coalesce(sum(l.amount_thb), 0) from public.purchase_order_lines l where l.po_id = po.id),
              'lines', coalesce(
                (select jsonb_agg(jsonb_build_object('line_no', l.line_no, 'item', i.code, 'qty', l.qty,
                                                     'purchase_unit', l.purchase_unit, 'qty_base', l.qty_base,
                                                     'unit_price_thb', l.unit_price_thb, 'amount_thb', l.amount_thb)
                                  order by l.line_no)
                   from public.purchase_order_lines l join public.items i on i.id = l.item_id
                  where l.po_id = po.id), '[]'::jsonb))
    from public.purchase_orders po where po.id = p_po_id
$$;

-- Next PO-YYMM-NNN for the current Bangkok month. Serialised so two drafts never share a code.
create function app.next_po_code() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_prefix text := 'PO-' || to_char(app.today(), 'YYMM') || '-';
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.purchase_orders.code'));
  select coalesce(max(substring(code from length(v_prefix) + 1)::integer), 0) + 1 into v_next
    from public.purchase_orders
   where starts_with(code, v_prefix) and substring(code from length(v_prefix) + 1) ~ '^[0-9]+$';
  return v_prefix || lpad(v_next::text, 3, '0');
end $$;

-- Locks and returns the PO after checking the caller may act on its site.
create function app.lock_po(p_po_id uuid) returns public.purchase_orders
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
begin
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'purchase order ' || coalesce(p_po_id::text, 'null');
  end if;
  perform app.require_site(v_po.site_id);
  return v_po;
end $$;

-- Raises self_approval_forbidden when separation of duties is on and the caller created,
-- last edited or submitted the PO.
create function app.require_other_approver(p_po public.purchase_orders) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select separation_of_duties from public.purchasing_settings)
     and auth.uid() in (p_po.created_by, p_po.updated_by, p_po.submitted_by) then
    raise exception 'self_approval_forbidden' using errcode = 'P0001', hint = p_po.code;
  end if;
end $$;

revoke all on function app.to_numeric(text), app.supplier_json(uuid), app.po_json(uuid), app.next_po_code(),
  app.lock_po(uuid), app.require_other_approver(public.purchase_orders)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Supplier commands (admin or purchasing manager, audited on entity `supplier`)
-- ---------------------------------------------------------------------------

-- Create (p_supplier_id null) or update a supplier. The code is fixed once created.
create function public.save_supplier(
  p_supplier_id uuid,
  p_code text,
  p_name_th text,
  p_contact text,
  p_lead_time_days integer,
  p_is_active boolean default true,
  p_reason text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid := p_supplier_id;
  v_code text := upper(btrim(p_code));
  v_before jsonb;
begin
  perform app.require_role(array['admin', 'purchasing_manager']::public.app_role[]);
  if nullif(btrim(p_name_th), '') is null or p_lead_time_days is null or p_lead_time_days < 0 or p_is_active is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  if v_id is null then
    if v_code is null or v_code !~ '^[A-Z0-9][A-Z0-9-]*$' then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'code';
    end if;
    if exists (select 1 from public.suppliers where code = v_code) then
      raise exception 'duplicate_code' using errcode = 'P0001', hint = v_code;
    end if;
    insert into public.suppliers (code, name_th, contact, lead_time_days, is_active, created_at, updated_at)
    values (v_code, btrim(p_name_th), nullif(btrim(p_contact), ''), p_lead_time_days, p_is_active, app.now(), app.now())
    returning id, code into v_id, v_code;
    perform app.audit('create', 'supplier', v_code, nullif(btrim(p_reason), ''), null, app.supplier_json(v_id));
  else
    select code into v_code from public.suppliers where id = v_id for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0001';
    end if;
    v_before := app.supplier_json(v_id);
    update public.suppliers set
      name_th = btrim(p_name_th),
      contact = nullif(btrim(p_contact), ''),
      lead_time_days = p_lead_time_days,
      is_active = p_is_active,
      updated_at = app.now()
    where id = v_id;
    perform app.audit('update', 'supplier', v_code, nullif(btrim(p_reason), ''), v_before, app.supplier_json(v_id));
  end if;
  return v_id;
end $$;

-- Add or change the price of one purchase unit of an item.
create function public.save_supplier_price(
  p_supplier_id uuid,
  p_item_id uuid,
  p_purchase_unit text,
  p_price_thb numeric,
  p_min_order_qty numeric default 0,
  p_reason text default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text;
  v_unit text := btrim(p_purchase_unit);
  v_before jsonb;
  v_id uuid;
begin
  perform app.require_role(array['admin', 'purchasing_manager']::public.app_role[]);
  select code into v_code from public.suppliers where id = p_supplier_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001', hint = 'supplier';
  end if;
  if p_price_thb is null or p_price_thb < 0 or coalesce(p_min_order_qty, 0) < 0 or nullif(v_unit, '') is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  -- Raises not_found / unknown_unit for an item or unit the master does not know.
  perform public.to_base(p_item_id, 1, v_unit);

  v_before := app.supplier_json(p_supplier_id);
  insert into public.supplier_prices (supplier_id, item_id, purchase_unit, price_thb, min_order_qty, created_at, updated_at)
  values (p_supplier_id, p_item_id, v_unit, p_price_thb, coalesce(p_min_order_qty, 0), app.now(), app.now())
  on conflict (supplier_id, item_id, purchase_unit) do update
    set price_thb = excluded.price_thb, min_order_qty = excluded.min_order_qty, updated_at = excluded.updated_at
  returning id into v_id;
  update public.suppliers set updated_at = app.now() where id = p_supplier_id;

  perform app.audit('save_price', 'supplier', v_code, nullif(btrim(p_reason), ''), v_before, app.supplier_json(p_supplier_id));
  return v_id;
end $$;

create function public.delete_supplier_price(p_price_id uuid, p_reason text default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_supplier_id uuid;
  v_code text;
  v_before jsonb;
begin
  perform app.require_role(array['admin', 'purchasing_manager']::public.app_role[]);
  select p.supplier_id, s.code into v_supplier_id, v_code
    from public.supplier_prices p join public.suppliers s on s.id = p.supplier_id
   where p.id = p_price_id
     for update of s;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_before := app.supplier_json(v_supplier_id);
  delete from public.supplier_prices where id = p_price_id;
  update public.suppliers set updated_at = app.now() where id = v_supplier_id;
  perform app.audit('delete_price', 'supplier', v_code, nullif(btrim(p_reason), ''), v_before, app.supplier_json(v_supplier_id));
end $$;

-- ---------------------------------------------------------------------------
-- Purchase order commands (audited on entity `purchase_order`, entity_id = PO code)
-- ---------------------------------------------------------------------------

-- Create (p_po_id null) or revise a draft. A rejected PO may be revised too, which returns
-- it to draft. p_lines is a JSON array of
--   { "item_id": uuid, "qty": number, "purchase_unit": text, "unit_price_thb": number|null, "note": text|null }
-- in purchase units; a missing price defaults to the supplier's price for that item and unit.
-- Lines are replaced as a whole. Returns the PO id.
create function public.save_po(
  p_po_id uuid,
  p_site_id uuid,
  p_supplier_id uuid,
  p_reason text,
  p_expected_on date,
  p_lines jsonb
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_id uuid := p_po_id;
  v_code text;
  v_before jsonb;
  v_site public.sites;
  v_supplier public.suppliers;
  v_line jsonb;
  v_no integer := 0;
  v_item public.items;
  v_qty numeric;
  v_unit text;
  v_factor numeric;
  v_price numeric;
begin
  perform app.require_role(array['purchasing_manager']::public.app_role[]);

  if v_id is not null then
    v_po := app.lock_po(v_id);
    if v_po.status not in ('draft', 'rejected') then
      raise exception 'po_not_editable' using errcode = 'P0001', hint = v_po.status::text;
    end if;
    v_before := app.po_json(v_id);
  end if;

  select * into v_site from public.sites where id = p_site_id;
  if not found then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'site';
  end if;
  perform app.require_site(v_site.id);
  if v_site.type <> 'central' and not (select allow_branch_po from public.purchasing_settings) then
    raise exception 'po_site_not_central' using errcode = 'P0001', hint = v_site.code;
  end if;

  select * into v_supplier from public.suppliers where id = p_supplier_id;
  if not found then
    raise exception 'invalid_input' using errcode = 'P0001', hint = 'supplier';
  end if;
  if not v_supplier.is_active then
    raise exception 'supplier_inactive' using errcode = 'P0001', hint = v_supplier.code;
  end if;

  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'po_empty' using errcode = 'P0001';
  end if;

  if v_id is null then
    v_code := app.next_po_code();
    insert into public.purchase_orders (code, site_id, supplier_id, status, reason, expected_on,
                                        created_by, created_at, updated_by, updated_at)
    values (v_code, v_site.id, v_supplier.id, 'draft', btrim(p_reason), p_expected_on,
            auth.uid(), app.now(), auth.uid(), app.now())
    returning id into v_id;
  else
    v_code := v_po.code;
    update public.purchase_orders set
      site_id = v_site.id,
      supplier_id = v_supplier.id,
      status = 'draft',
      reason = btrim(p_reason),
      expected_on = p_expected_on,
      submitted_by = null,
      submitted_at = null,
      updated_by = auth.uid(),
      updated_at = app.now()
    where id = v_id;
    delete from public.purchase_order_lines where po_id = v_id;
  end if;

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
    v_qty := app.to_numeric(v_line->>'qty');
    v_unit := btrim(v_line->>'purchase_unit');
    if v_qty is null or v_qty <= 0 or nullif(v_unit, '') is null then
      raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no || ': qty/unit';
    end if;
    v_factor := public.to_base(v_item.id, 1, v_unit); -- unknown_unit for a unit the item does not have

    if v_line ? 'unit_price_thb' and jsonb_typeof(v_line->'unit_price_thb') <> 'null'
       and btrim(v_line->>'unit_price_thb') <> '' then
      v_price := app.to_numeric(v_line->>'unit_price_thb');
      if v_price is null or v_price < 0 then
        raise exception 'invalid_input' using errcode = 'P0001', hint = 'line ' || v_no || ': price';
      end if;
    else
      select sp.price_thb into v_price from public.supplier_prices sp
       where sp.supplier_id = v_supplier.id and sp.item_id = v_item.id and sp.purchase_unit = v_unit;
      if not found then
        raise exception 'price_required' using errcode = 'P0001', hint = v_item.code || ' ' || v_unit;
      end if;
    end if;

    insert into public.purchase_order_lines (po_id, line_no, item_id, qty, purchase_unit, unit_to_base, qty_base,
                                             unit_price_thb, note)
    values (v_id, v_no, v_item.id, v_qty, v_unit, v_factor, public.to_base(v_item.id, v_qty, v_unit),
            v_price, nullif(btrim(v_line->>'note'), ''));
  end loop;

  perform app.audit(case when v_before is null then 'create' else 'update' end, 'purchase_order', v_code,
                    null, v_before, app.po_json(v_id), v_site.id);
  return v_id;
end $$;

create function public.submit_po(p_po_id uuid) returns public.po_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_before jsonb;
begin
  perform app.require_role(array['purchasing_manager']::public.app_role[]);
  v_po := app.lock_po(p_po_id);
  if v_po.status <> 'draft' then
    raise exception 'po_not_draft' using errcode = 'P0001', hint = v_po.status::text;
  end if;
  if not exists (select 1 from public.purchase_order_lines where po_id = v_po.id) then
    raise exception 'po_empty' using errcode = 'P0001';
  end if;
  v_before := app.po_json(v_po.id);
  update public.purchase_orders
     set status = 'pending_approval', submitted_by = auth.uid(), submitted_at = app.now()
   where id = v_po.id;
  perform app.audit('submit', 'purchase_order', v_po.code, v_po.reason, v_before, app.po_json(v_po.id), v_po.site_id);
  return 'pending_approval';
end $$;

create function public.approve_po(p_po_id uuid, p_note text default null) returns public.po_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_before jsonb;
begin
  perform app.require_role(array['approver']::public.app_role[]);
  v_po := app.lock_po(p_po_id);
  if v_po.status <> 'pending_approval' then
    raise exception 'po_not_pending' using errcode = 'P0001', hint = v_po.status::text;
  end if;
  perform app.require_other_approver(v_po);
  v_before := app.po_json(v_po.id);
  update public.purchase_orders
     set status = 'approved', approved_by = auth.uid(), approved_at = app.now(), approval_note = nullif(btrim(p_note), '')
   where id = v_po.id;
  perform app.audit('approve', 'purchase_order', v_po.code, nullif(btrim(p_note), ''), v_before, app.po_json(v_po.id), v_po.site_id);
  return 'approved';
end $$;

create function public.reject_po(p_po_id uuid, p_reason text) returns public.po_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_before jsonb;
begin
  perform app.require_role(array['approver']::public.app_role[]);
  v_po := app.lock_po(p_po_id);
  if v_po.status <> 'pending_approval' then
    raise exception 'po_not_pending' using errcode = 'P0001', hint = v_po.status::text;
  end if;
  perform app.require_other_approver(v_po);
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  v_before := app.po_json(v_po.id);
  update public.purchase_orders
     set status = 'rejected', rejected_by = auth.uid(), rejected_at = app.now(), rejection_reason = btrim(p_reason)
   where id = v_po.id;
  perform app.audit('reject', 'purchase_order', v_po.code, btrim(p_reason), v_before, app.po_json(v_po.id), v_po.site_id);
  return 'rejected';
end $$;

-- Issue an approved PO to its supplier. Anything not yet approved raises po_not_approved (spec §8.1).
create function public.send_po(p_po_id uuid) returns public.po_status
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_before jsonb;
begin
  perform app.require_role(array['purchasing_manager']::public.app_role[]);
  v_po := app.lock_po(p_po_id);
  if v_po.status = 'sent' then
    raise exception 'po_already_sent' using errcode = 'P0001';
  end if;
  if v_po.status <> 'approved' then
    raise exception 'po_not_approved' using errcode = 'P0001', hint = v_po.status::text;
  end if;
  v_before := app.po_json(v_po.id);
  update public.purchase_orders set status = 'sent', sent_by = auth.uid(), sent_at = app.now() where id = v_po.id;
  perform app.audit('send', 'purchase_order', v_po.code, null, v_before, app.po_json(v_po.id), v_po.site_id);
  return 'sent';
end $$;

-- Names of the people on the POs the caller can see (creator, editor, submitter, approver,
-- rejecter, sender). app_users is readable only by admins, so screens read names here.
create function public.po_actor_names() returns table (user_id uuid, name_th text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.name_th
    from public.app_users u
   where app.can_read_purchasing()
     and u.id in (
       select unnest(array[po.created_by, po.updated_by, po.submitted_by, po.approved_by, po.rejected_by, po.sent_by])
         from public.purchase_orders po
        where app.can_access_site(po.site_id))
$$;

-- Admin: purchasing rules pending spec §11 confirmation.
create function public.update_purchasing_settings(
  p_separation_of_duties boolean,
  p_allow_branch_po boolean,
  p_reason text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_before jsonb;
begin
  perform app.require_role(array['admin']::public.app_role[]);
  if p_separation_of_duties is null or p_allow_branch_po is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select to_jsonb(s) - 'id' - 'updated_at' - 'updated_by' into v_before from public.purchasing_settings s for update;
  update public.purchasing_settings
     set separation_of_duties = p_separation_of_duties, allow_branch_po = p_allow_branch_po,
         updated_by = auth.uid(), updated_at = app.now()
   where id;
  perform app.audit('update', 'purchasing_settings', 'purchasing', btrim(p_reason), v_before,
                    jsonb_build_object('separation_of_duties', p_separation_of_duties, 'allow_branch_po', p_allow_branch_po));
end $$;

revoke all on function
  public.save_supplier(uuid, text, text, text, integer, boolean, text),
  public.save_supplier_price(uuid, uuid, text, numeric, numeric, text),
  public.delete_supplier_price(uuid, text),
  public.save_po(uuid, uuid, uuid, text, date, jsonb),
  public.submit_po(uuid),
  public.approve_po(uuid, text),
  public.reject_po(uuid, text),
  public.send_po(uuid),
  public.update_purchasing_settings(boolean, boolean, text),
  public.po_actor_names()
from public, anon;
grant execute on function
  public.save_supplier(uuid, text, text, text, integer, boolean, text),
  public.save_supplier_price(uuid, uuid, text, numeric, numeric, text),
  public.delete_supplier_price(uuid, text),
  public.save_po(uuid, uuid, uuid, text, date, jsonb),
  public.submit_po(uuid),
  public.approve_po(uuid, text),
  public.reject_po(uuid, text),
  public.send_po(uuid),
  public.update_purchasing_settings(boolean, boolean, text),
  public.po_actor_names()
to authenticated;
