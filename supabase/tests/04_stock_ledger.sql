-- 04 stock ledger: privileges, append-only guarantees, function hygiene, the seeded opening
-- balance and the lot picker's policy order.
begin;
select plan(16);

select set_config('app.now', '2026-09-24T03:00:00Z', true);

-- Seed ------------------------------------------------------------------------------------
select is((select count(*)::int from public.lots), 78, '04: 78 opening lots seeded');
select is(
  (select count(*)::int from public.stock_movements where movement_type = 'opening_balance'),
  78,
  '04: one opening_balance movement per lot'
);
select is(
  (select count(*)::int from public.lots l join public.lot_balances b on b.lot_id = l.id where b.on_hand_qty <> l.qty_on_hand),
  0,
  'lot cache equals the ledger sum for every lot'
);

-- Privileges --------------------------------------------------------------------------------
select ok(
  not has_table_privilege('authenticated', 'public.stock_movements', 'insert')
  and not has_table_privilege('authenticated', 'public.stock_movements', 'update')
  and not has_table_privilege('authenticated', 'public.stock_movements', 'delete')
  and not has_table_privilege('authenticated', 'public.stock_movements', 'truncate')
  and not has_table_privilege('service_role', 'public.stock_movements', 'update')
  and not has_table_privilege('service_role', 'public.stock_movements', 'delete'),
  '04: ledger update/delete revoked from app roles'
);
select ok(
  not has_table_privilege('authenticated', 'public.lots', 'insert')
  and not has_table_privilege('authenticated', 'public.lots', 'update')
  and not has_table_privilege('authenticated', 'public.lots', 'delete')
  and not has_table_privilege('authenticated', 'public.command_log', 'insert')
  and not has_table_privilege('authenticated', 'public.command_log', 'update'),
  'lots and command_log are written only by command functions'
);
select ok(
  has_table_privilege('authenticated', 'public.lot_balances', 'select')
  and has_table_privilege('authenticated', 'public.stock_balances', 'select')
  and has_table_privilege('authenticated', 'public.location_stock_balances', 'select')
  and has_table_privilege('authenticated', 'public.stock_movement_history', 'select'),
  'authenticated reads balances and history'
);
select is(
  (select array_agg(c.relname::text order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and c.relname in ('lot_balances', 'stock_balances', 'location_stock_balances', 'stock_movement_history')
      and c.reloptions @> array['security_invoker=true']),
  array['location_stock_balances', 'lot_balances', 'stock_balances', 'stock_movement_history'],
  'balance views are security_invoker so RLS applies'
);
select ok(
  not has_function_privilege('anon', 'public.post_opening_balance(uuid, uuid, text, numeric, numeric, timestamptz, date, text)', 'execute')
  and not has_function_privilege('anon', 'public.adjust_stock(uuid, numeric, text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.adjust_stock(uuid, numeric, text, text)', 'execute'),
  'commands: authenticated only'
);
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and p.proname in ('command_start', 'command_finish', 'create_lot', 'post_movement', 'usable_qty', 'pick_lots', 'consume_lots')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  '{}'::text[],
  '04: internal stock helpers are not callable by app roles'
);
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('post_opening_balance', 'adjust_stock')
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  array['adjust_stock', 'post_opening_balance'],
  'stock commands are security definer with search_path = '''''
);

-- Append-only -------------------------------------------------------------------------------
select throws_ok(
  $$ update public.stock_movements set note = 'x' $$,
  'P0001', 'ledger_immutable',
  '04: update on the ledger raises even for the owner'
);
select throws_ok(
  $$ delete from public.stock_movements $$,
  'P0001', 'ledger_immutable',
  '04: delete on the ledger raises even for the owner'
);

-- Picker ------------------------------------------------------------------------------------
select results_eq(
  $$ select lot_code, qty from app.pick_lots((select id from public.sites where code = 'CW'),
       (select id from public.items where code = 'COCONUT-MILK'), 5000) $$,
  $$ values ('CW-COCONUT-B'::text, 5000::numeric) $$,
  '04: FEFO coconut milk picks CW-COCONUT-B'
);
select results_eq(
  $$ select lot_code, qty from app.pick_lots((select id from public.sites where code = 'CW'),
       (select id from public.items where code = 'JASMINE-RICE'), 50000) $$,
  $$ values ('CW-RICE-A'::text, 45000::numeric), ('CW-RICE-B'::text, 5000::numeric) $$,
  '04: FIFO rice picks CW-RICE-A 45000 then CW-RICE-B 5000'
);
select results_eq(
  $$ select lot_code, qty from app.pick_lots((select id from public.sites where code = 'CW'),
       (select id from public.items where code = 'HOLY-BASIL'), 1000) $$,
  $$ values ('CW-BASIL-B'::text, 1000::numeric) $$,
  '04: expired CW-BASIL-A is skipped'
);
select throws_ok(
  $$ select * from app.pick_lots((select id from public.sites where code = 'CW'),
       (select id from public.items where code = 'HOLY-BASIL'), 2501) $$,
  'P0001', 'insufficient_stock',
  '04: more than usable stock raises insufficient_stock'
);

select * from finish();
rollback;
