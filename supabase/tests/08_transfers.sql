-- 08 replenishment and transfers: privileges, function hygiene, the seeded requests, and the
-- S03 shipment end to end as U-WH and U-MGR-SIAM under RLS (tests/db/08-transfers.test.ts
-- covers every step and rule in detail).
begin;
select plan(14);

select set_config('app.now', '2026-09-24T03:00:00Z', true);

-- Seed ------------------------------------------------------------------------------------
select results_eq(
  $$ select code, status::text from public.replenishment_requests order by code $$,
  $$ values ('RQ-2609-001'::text, 'submitted'::text), ('RQ-2609-002', 'approved') $$,
  '08: seeds RQ-2609-001 submitted and RQ-2609-002 approved'
);

-- Privileges --------------------------------------------------------------------------------
select is(
  (select coalesce(array_agg(t order by t), '{}')
     from unnest(array['replenishment_requests', 'replenishment_request_lines', 'transfers', 'transfer_lines',
                       'transfer_lot_picks', 'transfer_discrepancies']) t
    where has_table_privilege('authenticated', 'public.' || t, 'insert')
       or has_table_privilege('authenticated', 'public.' || t, 'update')
       or has_table_privilege('authenticated', 'public.' || t, 'delete')
       or has_table_privilege('authenticated', 'public.' || t, 'truncate')
       or not has_table_privilege('authenticated', 'public.' || t, 'select')),
  '{}'::text[],
  '08: transfer tables are read-only to authenticated; commands write them'
);
select is(
  (select array_agg(c.relname::text order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and c.relname in ('transfers_in_transit', 'in_transit_balances')
      and c.reloptions @> array['security_invoker=true']),
  array['in_transit_balances', 'transfers_in_transit'],
  '08: in-transit views are security_invoker so RLS applies'
);
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('submit_replenishment_request', 'approve_replenishment_request', 'reject_replenishment_request',
                        'transfer_pick_preview', 'ship_transfer', 'receive_transfer', 'resolve_transfer_discrepancy',
                        'transfer_actor_names', 'transfer_site_names')
      and p.prosecdef and p.proconfig @> array['search_path=""']
      and has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')),
  array['approve_replenishment_request', 'receive_transfer', 'reject_replenishment_request', 'resolve_transfer_discrepancy',
        'ship_transfer', 'submit_replenishment_request', 'transfer_actor_names', 'transfer_pick_preview', 'transfer_site_names'],
  '08: commands are security definer with search_path = '''', authenticated only'
);
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and p.proname in ('next_request_code', 'next_transfer_code', 'replenishment_json', 'lock_request', 'default_receive_location')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  '{}'::text[],
  '08: internal helpers are not callable by app roles'
);

-- S03 under RLS -----------------------------------------------------------------------------
create temp table s03 (transfer_id uuid, transfer_code text) on commit drop;
grant all on s03 to authenticated;

select set_config('request.jwt.claims', '{"sub":"' || (select id from public.app_users where code = 'U-WH') || '","role":"authenticated"}', true);
set local role authenticated;
insert into s03
select (r->>'transfer_id')::uuid, r->>'transfer_code'
  from (select public.ship_transfer((select id from public.replenishment_requests where code = 'RQ-2609-002'), 'TR-2609-001-SHIP') as r) x;

select matches((select transfer_code from s03), '^TR-2609-[0-9]{3}$', 'S03: the transfer is numbered TR-2609-NNN (TR-2609-001 on a fresh database)');
select results_eq(
  $$ select i.code, p.source_lot_code, p.qty
       from public.transfer_lot_picks p join public.transfer_lines l on l.id = p.transfer_line_id
       join public.items i on i.id = l.item_id
      order by l.line_no, p.pick_no $$,
  $$ values ('PORK-MINCED'::text, 'CW-PORK-A'::text, 10000::numeric), ('COCONUT-MILK', 'CW-COCONUT-B', 5000),
            ('JASMINE-RICE', 'CW-RICE-A', 45000), ('JASMINE-RICE', 'CW-RICE-B', 5000), ('HOLY-BASIL', 'CW-BASIL-B', 1000) $$,
  'S03: FEFO coconut B, FIFO rice A then B, expired CW-BASIL-A skipped'
);
select is(
  (select available_qty from public.stock_balances where site_code = 'CW' and item_code = 'PORK-MINCED'),
  25000::numeric,
  'S03: CW pork 25 kg after shipping 10 kg'
);
select is(
  (select qty from public.in_transit_balances where item_code = 'PORK-MINCED'),
  10000::numeric,
  'S03: 10 kg pork in transit'
);
reset role;

select set_config('request.jwt.claims', '{"sub":"' || (select id from public.app_users where code = 'U-MGR-SIAM') || '","role":"authenticated"}', true);
set local role authenticated;
select is(
  (select available_qty from public.stock_balances where site_code = 'BR-SIAM' and item_code = 'PORK-MINCED'),
  3000::numeric,
  'S03: in-transit pork is not in BR-SIAM stock yet'
);
select is(
  (public.receive_transfer((select transfer_id from s03), (
     select jsonb_agg(jsonb_build_object('item_id', l.item_id,
                                         'qty_received', case when i.code = 'PORK-MINCED' then 9000 else l.qty_shipped end,
                                         'note', case when i.code = 'PORK-MINCED' then 'ถุงรั่ว 1 ถุง' end))
       from public.transfer_lines l join public.items i on i.id = l.item_id
      where l.transfer_id = (select transfer_id from s03)), 'TR-2609-001-RECV'))->>'result',
  'ok',
  'S03: U-MGR-SIAM receives the transfer'
);
select is(
  (select available_qty from public.stock_balances where site_code = 'BR-SIAM' and item_code = 'PORK-MINCED'),
  12000::numeric,
  'S03: BR-SIAM pork 3 + 9 kg, never more than was received'
);
select is(
  (select coalesce(sum(qty), 0) from public.in_transit_balances where item_code = 'PORK-MINCED'),
  0::numeric,
  'S03: nothing left in transit'
);
select results_eq(
  $$ select i.code, d.qty_diff, d.status::text from public.transfer_discrepancies d join public.items i on i.id = d.item_id $$,
  $$ values ('PORK-MINCED'::text, 1000::numeric, 'under_investigation'::text) $$,
  'S03: 1 kg pork discrepancy under investigation'
);
reset role;

select * from finish();
rollback;
