# 05: ผู้ขาย ใบสั่งซื้อ (PO) และการอนุมัติ

**What to build:** ผู้จัดการจัดซื้อสร้าง PO (ผู้ขาย รายการ จำนวน หน่วยซื้อ ราคา เหตุผล) ส่งอนุมัติ ผู้อนุมัติอนุมัติ/ปฏิเสธพร้อมเหตุผล ห้ามอนุมัติของตัวเอง PO ที่ยังไม่อนุมัติส่งผู้ขายไม่ได้

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] ตาราง suppliers, supplier_prices, purchase_orders, purchase_order_lines + RLS; seed ผู้ขาย ราคา และ PO 5 ใบจาก mock-data/documents.json
- [ ] ฟังก์ชัน submit / approve / reject / send PO พร้อมสถานะและ audit_log
- [ ] หน้า รายการ PO (กรองสถานะ), สร้าง/แก้ PO ร่าง (ราคาเริ่มจาก supplier_prices), หน้าอนุมัติที่แสดงจำนวน ราคา ผู้ขาย เหตุผล ยอดรวม
- [ ] หน้าผู้ขายแบบง่าย (รายการ + ราคา)
- [ ] S01 ผ่านทุก step
