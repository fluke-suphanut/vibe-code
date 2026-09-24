-- 05 suppliers and purchase orders: privileges, command function hygiene and S01 in SQL.
begin;
select plan(14);

select is((select count(*)::int from public.suppliers), 4, '05: 4 seeded suppliers');
select is((select count(*)::int from public.supplier_prices), 26, '05: 26 seeded supplier prices');
select is(
  (select array_agg(code || ':' || status::text order by code) from public.purchase_orders),
  array['PO-2609-001:approved', 'PO-2609-002:pending_approval', 'PO-2609-003:draft',
        'PO-2609-004:pending_approval', 'PO-2609-005:rejected'],
  '05: 5 seeded purchase orders in their documented states'
);

select ok(
  (select bool_and(not has_table_privilege('authenticated', t, 'insert')
                   and not has_table_privilege('authenticated', t, 'update')
                   and not has_table_privilege('authenticated', t, 'delete')
                   and has_table_privilege('authenticated', t, 'select'))
     from unnest(array['public.suppliers', 'public.supplier_prices', 'public.purchase_orders',
                       'public.purchase_order_lines', 'public.purchasing_settings']) t),
  'authenticated reads purchasing tables and writes them only through command functions'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('save_supplier', 'save_supplier_price', 'delete_supplier_price', 'save_po', 'submit_po',
                        'approve_po', 'reject_po', 'send_po', 'update_purchasing_settings')
      and p.prosecdef and p.proconfig @> array['search_path=""']
      and not has_function_privilege('anon', p.oid, 'execute')
      and has_function_privilege('authenticated', p.oid, 'execute')),
  array['approve_po', 'delete_supplier_price', 'reject_po', 'save_po', 'save_supplier', 'save_supplier_price',
        'send_po', 'submit_po', 'update_purchasing_settings'],
  'purchasing commands are security definer, search_path = '''', callable by authenticated and not anon'
);

select ok(
  not has_function_privilege('authenticated', 'app.lock_po(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'app.next_po_code()', 'execute')
  and not has_function_privilege('authenticated', 'app.po_json(uuid)', 'execute'),
  'internal PO helpers are not callable by app users'
);

-- S01 as SQL, one actor at a time.
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-DUAL'), 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$ select public.approve_po((select id from public.purchase_orders where code = 'PO-2609-002')) $$,
  'P0001', 'self_approval_forbidden',
  'S01: U-DUAL cannot approve the PO they created'
);
reset role;

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-STAFF-SIAM'), 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$ select public.approve_po('00000000-0000-0000-0000-000000000000') $$,
  '42501', 'forbidden',
  'S01: branch staff cannot approve a PO'
);
select is((select count(*)::int from public.purchase_orders), 0, 'S08: branch staff sees no purchase orders');
reset role;

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-APPROVER'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(
  public.approve_po((select id from public.purchase_orders where code = 'PO-2609-002')),
  'approved'::public.po_status,
  'S01: U-APPROVER approves PO-2609-002'
);
reset role;

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-PURCH'), 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$ select public.send_po((select id from public.purchase_orders where code = 'PO-2609-003')) $$,
  'P0001', 'po_not_approved',
  'S01: a draft PO cannot be sent to the supplier'
);
reset role;

select is(
  (select count(*)::int from public.audit_log where entity = 'purchase_order' and entity_id = 'PO-2609-002' and action = 'approve'),
  1,
  'S01: the approval is audited'
);

-- Review fix: purchase_order audit rows carry prices, so a branch manager must not read them,
-- even for a branch PO (allow_branch_po); other audit rows of their site stay visible.
insert into public.audit_log (action, entity, entity_id, site_id, after)
values ('create', 'purchase_order', 'PO-TEST-BR', (select id from public.sites where code = 'BR-SIAM'),
        jsonb_build_object('total_thb', 145)),
       ('update', 'site_probe', 'PROBE-BR', (select id from public.sites where code = 'BR-SIAM'), null);
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.app_users where code = 'U-MGR-SIAM'), 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.audit_log where entity = 'purchase_order'), 0,
  'branch manager cannot read purchase_order audit rows (prices) of their own branch');
select is((select count(*)::int from public.audit_log where entity_id = 'PROBE-BR'), 1,
  'branch manager still reads other audit rows of their branch');
reset role;

select * from finish();
rollback;
