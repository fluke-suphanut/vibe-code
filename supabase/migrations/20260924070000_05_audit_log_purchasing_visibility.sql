-- 05 review fix: purchase_order audit rows carry prices and totals (app.po_json), so a branch
-- manager may read them only when they may read purchasing data at all. Otherwise a branch PO
-- (purchasing_settings.allow_branch_po) would leak prices through audit_log even though RLS
-- hides purchase_orders and supplier_prices from branch managers.
drop policy audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log for select to authenticated
  using (app.has_any_role(array['admin', 'executive']::public.app_role[])
         or (site_id is not null and app.has_role('branch_manager') and app.can_access_site(site_id)
             and (entity <> 'purchase_order' or (select app.can_read_purchasing()))));
