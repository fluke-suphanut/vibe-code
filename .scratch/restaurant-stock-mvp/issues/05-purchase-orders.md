# 05: ผู้ขาย ใบสั่งซื้อ (PO) และการอนุมัติ

**What to build:** ผู้จัดการจัดซื้อสร้าง PO (ผู้ขาย รายการ จำนวน หน่วยซื้อ ราคา เหตุผล) ส่งอนุมัติ ผู้อนุมัติอนุมัติ/ปฏิเสธพร้อมเหตุผล ห้ามอนุมัติของตัวเอง PO ที่ยังไม่อนุมัติส่งผู้ขายไม่ได้

**Blocked by:** 03

**Status:** done

- [x] ตาราง suppliers, supplier_prices, purchase_orders, purchase_order_lines + RLS; seed ผู้ขาย ราคา และ PO 5 ใบจาก mock-data/documents.json
- [x] ฟังก์ชัน submit / approve / reject / send PO พร้อมสถานะและ audit_log
- [x] หน้า รายการ PO (กรองสถานะ), สร้าง/แก้ PO ร่าง (ราคาเริ่มจาก supplier_prices), หน้าอนุมัติที่แสดงจำนวน ราคา ผู้ขาย เหตุผล ยอดรวม
- [x] หน้าผู้ขายแบบง่าย (รายการ + ราคา)
- [x] S01 ผ่านทุก step

## Notes

- Statuses (`public.po_status`): `draft → pending_approval → approved | rejected`, `approved → sent`. `partially_received`, `received` and `cancelled` already exist in the enum for ticket 07; nothing sets them yet. Receiving (07) should accept `approved`, `sent` and `partially_received` (S02 receives PO-2609-001, which is `approved`, not `sent`) and raise `po_not_approved` otherwise.
- Lines (`purchase_order_lines`) store `qty` + `purchase_unit` as typed, the factor at the time (`unit_to_base`), `qty_base` (what receiving compares against: PO-2609-001 is 100000 g), `unit_price_thb` per purchase unit (excl. tax/shipping) and a generated `amount_thb`. PO total = sum of `amount_thb`; lot unit cost per base unit = `unit_price_thb / unit_to_base`.
- Commands (security definer, audited on entity `purchase_order`, entity_id = PO code, with site): `save_po(p_po_id|null, p_site_id, p_supplier_id, p_reason, p_expected_on, p_lines jsonb) → uuid` (purchasing_manager; creates `PO-YYMM-NNN` per Bangkok month, or revises a draft/rejected PO, which returns it to draft and replaces its lines; a line without `unit_price_thb` takes the supplier price for that item+unit or raises `price_required`), `submit_po`, `approve_po(id, note?)`, `reject_po(id, reason)` (approver), `send_po` (purchasing_manager). Each returns the new status.
- Separation of duties (spec §11.4): with `purchasing_settings.separation_of_duties` on (default), the creator, last editor or submitter of a PO gets `self_approval_forbidden` on approve and reject. `purchasing_settings.allow_branch_po` (default off, §11.3) keeps POs to the central site (`po_site_not_central`). Admins change both with `update_purchasing_settings(sod, allow_branch_po, reason)`; no settings screen yet (ticket 02's settings page could add one). Approval limits (วงเงิน) are not modelled: single-level approval.
- RLS: `suppliers` readable by every signed-in user; `supplier_prices`, `purchase_orders`, `purchase_order_lines` only by admin, purchasing_manager, approver, warehouse_staff and executive (`app.can_read_purchasing()`), POs further limited to accessible sites. Branch roles see no POs or prices. No table write grants; everything goes through functions.
- `app_users` is admin-only, so screens get names of people on visible POs from `public.po_actor_names()`. Dashboard (14) can count `status = 'pending_approval'` directly on `purchase_orders`.
- Supplier commands (admin or purchasing_manager, audited on entity `supplier`): `save_supplier(id|null, code, name, contact, lead_time_days, is_active, reason)`, `save_supplier_price(supplier, item, unit, price, min_qty, reason)` (upsert; unit checked with `to_base`), `delete_supplier_price(price_id, reason)`.
- New error codes in `src/lib/errors.ts`: `self_approval_forbidden`, `po_not_approved`, `po_already_sent`, `po_not_pending`, `po_not_draft`, `po_not_editable`, `po_empty`, `po_site_not_central`, `reason_required`, `price_required`, `supplier_inactive`, `item_inactive`.
- Screens: `/purchase-orders` (status filter via `?status=`, scoped to the current site), `/purchase-orders/new`, `/purchase-orders/[id]` (approval summary, lines with base-unit quantity and agreed-price comparison, actions per role, history), `/purchase-orders/[id]/edit`, `/suppliers`, `/suppliers/new`, `/suppliers/[id]`. Nav entries "ใบสั่งซื้อ" and "ผู้ขาย" for the purchasing reader roles.
- e2e creates POs whose reason contains `E2E-<PROJECT>` and suppliers coded `E2E-<PROJECT>-<ts>`, and deletes them (plus their audit rows) in `afterAll`; the seeded POs are only read, never changed.
