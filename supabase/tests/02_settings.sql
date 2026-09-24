-- 02 settings: master-data tables are written only through audited admin commands.
begin;
select plan(7);

select is(
  (select coalesce(array_agg(table_name || ':' || privilege_type order by table_name, privilege_type), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and table_name in ('sites', 'locations', 'app_users', 'user_roles', 'user_sites', 'audit_log')
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  '{}'::text[],
  'authenticated cannot write settings tables or the audit log directly'
);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_site', 'update_site', 'delete_site', 'create_location', 'update_location',
                        'delete_location', 'create_app_user', 'update_app_user')
      and not (p.prosecdef and p.proconfig @> array['search_path=""'])),
  '{}'::text[],
  'settings commands are security definer with an empty search_path'
);

select ok(
  (select bool_and(has_function_privilege('authenticated', p.oid, 'execute')
                   and not has_function_privilege('anon', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_site', 'update_site', 'delete_site', 'create_location', 'update_location',
                        'delete_location', 'create_app_user', 'update_app_user')),
  'settings commands are executable by authenticated and not by anon'
);

select ok(
  not has_function_privilege('authenticated', 'app.set_user_access(uuid, public.app_role[], boolean, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'app.user_snapshot(uuid)', 'execute'),
  'RLS-bypassing user helpers are not callable by app users'
);

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  '{}'::text[],
  'anon cannot execute any function in public'
);

select is(
  (select coalesce(array_agg(distinct table_name::text order by table_name::text), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'TRUNCATE'),
  '{}'::text[],
  'authenticated cannot truncate any public table (truncate ignores RLS)'
);

-- Non-admin call is refused before anything changes.
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-000000000000", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$ select public.create_site('BR-X', 'branch', 'x', null, false, 'r') $$,
  '42501', 'forbidden',
  'a caller without the admin role is forbidden'
);
reset role;

select * from finish();
rollback;
