-- 10 waste: privileges, function hygiene, and S06 through record_waste as the branch manager.
begin;
select plan(12);

select set_config('app.now', '2026-09-24T03:00:00Z', true);

-- Schema and privileges ---------------------------------------------------------------------
select is(
  enum_range(null::public.waste_type)::text[],
  array['expired', 'damaged', 'spoiled', 'prep_loss', 'customer_return', 'other'],
  '10: waste types'
);
select ok(
  has_table_privilege('authenticated', 'public.waste_records', 'select')
  and not has_table_privilege('authenticated', 'public.waste_records', 'insert')
  and not has_table_privilege('authenticated', 'public.waste_records', 'update')
  and not has_table_privilege('authenticated', 'public.waste_records', 'delete')
  and not has_table_privilege('authenticated', 'public.waste_records', 'truncate')
  and not has_table_privilege('anon', 'public.waste_records', 'select')
  and not has_table_privilege('anon', 'public.waste_record_details', 'select'),
  '10: waste records are read-only to authenticated and hidden from anon'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.waste_records'::regclass)
  and (select c.reloptions @> array['security_invoker=true'] from pg_class c where c.oid = 'public.waste_record_details'::regclass),
  '10: RLS on waste_records; the details view is security_invoker'
);
select ok(
  has_function_privilege('authenticated', 'public.record_waste(uuid, numeric, public.waste_type, text, text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.record_waste(uuid, numeric, public.waste_type, text, text, text, text)', 'execute'),
  '10: record_waste is callable by authenticated only'
);
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname in ('next_waste_code', 'write_waste', 'record_waste_lines')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  '{}'::text[],
  '10: internal waste helpers are not callable by app roles'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
    where p.oid = 'public.record_waste(uuid, numeric, public.waste_type, text, text, text, text)'::regprocedure),
  'record_waste is security definer with search_path = '''''
);

-- S06 as U-MGR-ARI --------------------------------------------------------------------------
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-MGR-ARI'), 'role', 'authenticated')::text, true);
set local role authenticated;

select is(
  (select public.record_waste((select id from public.lots where code = 'ARI-SPROUT-A'), 2000, 'expired',
     'ถั่วงอกหมดอายุ ส่งกลิ่น', 'W-2609-001') ->> 'value_thb')::numeric,
  60::numeric,
  'S06: 2 kg of ARI-SPROUT-A is worth 60 THB at lot cost'
);
select is(
  (select on_hand_qty from public.lot_balances where lot_code = 'ARI-SPROUT-A'),
  500::numeric,
  'S06: ARI-SPROUT-A drops to 500 g'
);
select is(
  (select public.record_waste((select id from public.lots where code = 'ARI-SPROUT-A'), 2000, 'expired',
     'ถั่วงอกหมดอายุ ส่งกลิ่น', 'W-2609-001') ->> 'result'),
  'duplicate',
  'S06: replaying the key is a no-op'
);
select is(
  (select count(*)::int from public.stock_movements m join public.lots l on l.id = m.lot_id
    where l.code = 'ARI-SPROUT-A' and m.movement_type = 'waste'),
  1,
  'S06: one waste movement after the replay'
);
select throws_ok(
  $$ select public.record_waste((select id from public.lots where code = 'ARI-SPROUT-A'), 501, 'expired', 'x', 'W-OVER') $$,
  'P0001', 'insufficient_stock',
  '10: waste above the lot balance is rejected'
);
reset role;

-- S08: the executive may read every site but cannot record waste.
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-EXEC'), 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$ select public.record_waste((select id from public.lots where code = 'ARI-PORK-A'), 100, 'damaged', 'ทดสอบ', 'W-EXEC') $$,
  '42501', 'forbidden',
  'S08: U-EXEC cannot record waste'
);
reset role;

select * from finish();
rollback;
