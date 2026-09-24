# 03: วัตถุดิบและหน่วยแปลง

**What to build:** ผู้ดูแลระบบจัดการวัตถุดิบได้ครบ: หน่วยฐาน อัตราแปลงหน่วยซื้อ/ใช้ กติกาล็อต (FEFO/FIFO) จุดสั่งซื้อคลังกลาง/สาขา และอายุเก็บ ทั้งระบบแปลงหน่วยผ่านฟังก์ชันเดียว

**Blocked by:** 01

**Status:** done

- [x] ตาราง items, item_units พร้อม RLS (ทุกคนที่ login อ่านได้, admin แก้ได้); seed 26 รายการจาก mock-data
- [x] ฟังก์ชันแปลงหน่วย SQL `to_base(item, qty, unit)` และ TS ที่ให้ผลตรงกัน; หน่วยที่ไม่รู้จักเป็น error ไม่ใช่ศูนย์
- [x] หน้า CRUD วัตถุดิบ + หน่วยแปลง แสดงหน่วยชัดเจน; ค้นหา/กรองตามหมวด
- [x] เทสต์: ลัง 12 ขวด น้ำปลา = 8400 ml, แผงไข่ = 30 ฟอง, หน่วยผิดถูกปฏิเสธ

## Notes

- Convert quantities only through `public.to_base(p_item_id uuid, p_qty numeric, p_unit text)` in SQL (returns base units rounded to 4 decimals) and `toBase(item, qty, unit)` from `src/lib/units.ts` in TS; both give the same result (tested for every seeded unit). `p_unit` is the item's base-unit code (factor 1) or one of its `item_units.unit` labels; anything else raises `unknown_unit` (never 0). An unknown item raises `not_found`, a null qty/unit `invalid_input`. POS/recipe tickets should route a `unknown_unit` failure to the exception queue.
- Tables: `items` (code, name_th, category, `base_unit` enum g/ml/pc, `lot_policy` enum FEFO/FIFO, `storage` enum cold/frozen/dry, shelf_life_days, reorder_point_central, reorder_point_branch in base units, is_active) and `item_units` (item_id, unit, to_base; unique per item; a base-unit code is never a row). Every signed-in user can select; nobody (not even admin) has table write grants.
- Admin-only commands, each audited on entity `item` with the item code as entity_id: `create_item(...) → uuid`, `update_item(...)` (code and base unit are fixed after creation, since lots/ledger/recipes store base units), `save_item_unit(item, unit, to_base)` (upsert), `delete_item_unit(item, unit)` (hard delete). Items are never deleted; deactivate with `update_item(..., p_is_active => false)`. Later tickets that reference a unit label (supplier prices, PO lines) should store the converted base quantity, since a factor can change later.
- Reorder points: `reorder_point_branch` is one value applied to every branch in its assortment (as in mock-data); per-site overrides are not modelled.
- New error codes in `src/lib/errors.ts`: `unknown_unit`, `duplicate_code`, `unit_is_base`, `invalid_conversion`.
- Foundation gap found: `alter default privileges in schema public revoke execute ... from public` does not remove Postgres' global PUBLIC execute grant, so new functions are callable by anon unless revoked. Every later function should `revoke all on function ... from public, anon` before `grant execute ... to authenticated` (done here; pgTAP checks it for the item functions).
- `/items` screens: list with search (name, code, unit label) and category filter via GET params `q`/`category`; `/items/new` (admin, else 404); `/items/[id]` with unit management, a conversion preview and the item form (read-only details for non-admins). Nav entry "วัตถุดิบ" is visible to every signed-in user.
- e2e items are created with codes `E2E-<PROJECT>-<timestamp>` in category `ทดสอบ E2E` and deleted in `afterAll`; set `E2E_SCREENSHOT_DIR` to save screenshots.
