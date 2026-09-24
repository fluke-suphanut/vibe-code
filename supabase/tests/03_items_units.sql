-- 03 items and unit conversions: to_base results, privileges and command function hygiene.
begin;
select plan(14);

select is(
  public.to_base((select id from public.items where code = 'FISH-SAUCE'), 1, 'ลัง 12 ขวด'),
  8400.0000::numeric,
  '03: ลัง 12 ขวด of fish sauce is 8400 ml'
);
select is(
  public.to_base((select id from public.items where code = 'EGG'), 1, 'แผง'),
  30.0000::numeric,
  '03: แผง of eggs is 30 pieces'
);
select is(
  public.to_base((select id from public.items where code = 'EGG'), 12, 'pc'),
  12::numeric,
  'the base unit converts at 1'
);
select throws_ok(
  $$ select public.to_base((select id from public.items where code = 'FISH-SAUCE'), 1, 'แผง') $$,
  'P0001', 'unknown_unit',
  '03: a unit the item does not have is rejected'
);
select throws_ok(
  $$ select public.to_base((select id from public.items where code = 'FISH-SAUCE'), 1, 'ขวด 600 มล.') $$,
  'P0001', 'unknown_unit',
  '03: another item''s unit is rejected'
);
select throws_ok(
  $$ select public.to_base((select id from public.items where code = 'FISH-SAUCE'), 1, 'g') $$,
  'P0001', 'unknown_unit',
  '03: a different base unit is rejected'
);

select is((select count(*)::int from public.items), 26, '03: 26 seeded items');

select ok(
  not has_table_privilege('authenticated', 'public.items', 'insert')
  and not has_table_privilege('authenticated', 'public.items', 'update')
  and not has_table_privilege('authenticated', 'public.items', 'delete')
  and not has_table_privilege('authenticated', 'public.item_units', 'insert')
  and not has_table_privilege('authenticated', 'public.item_units', 'update')
  and not has_table_privilege('authenticated', 'public.item_units', 'delete'),
  'authenticated writes items only through command functions'
);
select ok(
  has_table_privilege('authenticated', 'public.items', 'select')
  and has_table_privilege('authenticated', 'public.item_units', 'select'),
  'authenticated can read items and units'
);
select ok(
  not has_function_privilege('anon', 'public.to_base(uuid, numeric, text)', 'execute')
  and not has_function_privilege('anon', 'public.create_item(text, text, text, public.base_unit, public.lot_policy, public.storage_type, integer, numeric, numeric)', 'execute'),
  'anon cannot call item functions'
);

-- Command functions: security definer with an empty search_path.
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('create_item', 'update_item', 'save_item_unit', 'delete_item_unit')
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  array['create_item', 'delete_item_unit', 'save_item_unit', 'update_item'],
  'item commands are security definer with search_path = ''''');

-- Running as a non-admin user.
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-WH'), 'role', 'authenticated')::text, true);
set local role authenticated;

select throws_ok(
  $$ select public.create_item('X-1', 'ทดสอบ', 'ทดสอบ', 'g', 'FIFO', 'dry', 3, 0, 0) $$,
  '42501', 'forbidden',
  '03: non-admin cannot create an item'
);
select is(
  public.to_base((select id from public.items where code = 'FISH-SAUCE'), 2, 'ขวด 700 มล.'),
  1400.0000::numeric,
  'any signed-in user can convert'
);

reset role;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-ADMIN'), 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok(
  $$ select public.save_item_unit((select id from public.items where code = 'EGG'), 'ลัง 12 แผง', 360) $$,
  '03: admin can add a unit conversion'
);

reset role;
select * from finish();
rollback;
