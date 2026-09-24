# 13: POS ยกเลิกและคืนรายการ

**What to build:** การยกเลิกจาก POS กลับรายการ movement ของ line เดิมเข้าล็อตเดิม การคืนอาหารที่ทำแล้วไม่เพิ่มยอดพร้อมใช้ แต่บันทึกเป็นของเสีย หรือคืนเข้าที่ผ่านการตรวจตาม refund_disposition

**Blocked by:** 09, 10

**Status:** ready-for-agent

- [ ] `ingest_pos_event` รองรับ `sale.cancelled` (reversal อ้างอิง movement เดิม) และ `sale.refunded` (waste ประเภท customer_return หรือ restock_inspected) — idempotent
- [ ] ยกเลิก/คืน line ที่ไม่มีต้นทางหรือเคยยกเลิกแล้ว → exception ไม่ใช่ error เงียบ
- [ ] หน้า รายการขาย POS แสดงประวัติยกเลิก/คืนต่อ line
- [ ] S13 และ S14 ผ่านทุก step
