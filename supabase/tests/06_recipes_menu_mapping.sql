-- 06 recipes and POS menu mapping: explode_menu results, frozen versions, privileges and
-- command function hygiene.
begin;
select plan(13);

select is(
  (select jsonb_object_agg(item_code, qty) from public.explode_menu('M001', '{}', 1, '2026-09-23T16:50:00Z')),
  (select jsonb_object_agg(i.code, g.qty) from public.recipe_ingredients g
     join public.recipe_versions v on v.id = g.recipe_version_id join public.recipes r on r.id = v.recipe_id
     join public.items i on i.id = g.item_id where r.code = 'R-KAPRAO' and v.version = 1),
  'S10: a sale before 2026-09-23T17:00Z uses R-KAPRAO v1'
);
select is(
  (select distinct version from public.explode_menu('M001', '{}', 1, '2026-09-23T17:00:00Z')),
  2,
  'S10: from 2026-09-23T17:00Z R-KAPRAO v2 applies'
);
select is(
  (select qty from public.explode_menu('M001', array['OPT-EGG', 'OPT-CHICKEN'], 1, '2026-09-23T05:30:00Z')
    where item_code = 'CHICKEN-BREAST'),
  150.0000::numeric,
  'S11: เปลี่ยนเป็นไก่ moves the pork quantity to chicken'
);
select ok(
  not exists (select 1 from public.explode_menu('M002', array['OPT-NO-PEANUT'], 1, '2026-09-23T05:30:00Z')
               where item_code = 'PEANUT'),
  'S11: ไม่ใส่ถั่ว removes peanuts'
);
select throws_ok(
  $$ select * from public.explode_menu('M999', '{}', 1, '2026-09-23T07:00:00Z') $$,
  'P0001', 'no_recipe',
  '06: M999 has no recipe'
);

select throws_ok(
  $$ update public.recipe_ingredients set qty = qty + 1
      where recipe_version_id = (select v.id from public.recipe_versions v join public.recipes r on r.id = v.recipe_id
                                  where r.code = 'R-KAPRAO' and v.version = 1) $$,
  'P0001', 'recipe_version_locked',
  '06: a started version cannot be edited, even by the table owner'
);

select ok(
  not exists (
    select 1 from unnest(array['recipes', 'recipe_versions', 'recipe_ingredients', 'recipe_options',
                               'recipe_option_adjustments', 'pos_menus']) t
     where has_table_privilege('authenticated', 'public.' || t, 'insert')
        or has_table_privilege('authenticated', 'public.' || t, 'update')
        or has_table_privilege('authenticated', 'public.' || t, 'delete')
        or not has_table_privilege('authenticated', 'public.' || t, 'select')),
  'authenticated reads recipe tables and writes only through command functions'
);

select ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('explode_menu', 'create_recipe', 'update_recipe', 'create_recipe_version',
                         'update_recipe_version', 'save_recipe_option', 'delete_recipe_option',
                         'save_pos_menu', 'map_menu')
       and has_function_privilege('anon', p.oid, 'execute')),
  'anon cannot call recipe functions'
);

select ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'app'
       and p.proname in ('item_id_by_code', 'recipe_version_json', 'recipe_option_json', 'pos_menu_json',
                         'write_recipe_ingredients', 'check_effective_from', 'guard_recipe_version')
       and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  'recipe helpers in schema app are not callable by app roles'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_recipe', 'update_recipe', 'create_recipe_version', 'update_recipe_version',
                        'save_recipe_option', 'delete_recipe_option', 'save_pos_menu', 'map_menu')
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  array['create_recipe', 'create_recipe_version', 'delete_recipe_option', 'map_menu', 'save_pos_menu',
        'save_recipe_option', 'update_recipe', 'update_recipe_version'],
  'recipe commands are security definer with search_path = '''''
);

-- Running as a branch manager.
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-MGR-SIAM'), 'role', 'authenticated')::text, true);
set local role authenticated;

select throws_ok(
  $$ select public.map_menu('M999', (select id from public.recipes where code = 'R-OMELETTE')) $$,
  '42501', 'forbidden',
  '06: non-admin cannot map a menu'
);
select is(
  (select count(*)::int from public.explode_menu('M007', '{}', 1)),
  3,
  'any signed-in user can explode a menu'
);

reset role;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-ADMIN'), 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok(
  $$ select public.map_menu('M999', (select id from public.recipes where code = 'R-OMELETTE'), 'S09') $$,
  '06: admin maps M999 to a recipe'
);

reset role;
select * from finish();
rollback;
