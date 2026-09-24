# 09: รับยอดขายจาก POS แล้วตัดสต็อกตามสูตร

**What to build:** POS ส่ง event ขายมาที่ webhook ระบบตรวจลายเซ็น บันทึก event ป้องกันหักซ้ำ แล้วตัดล็อตของสาขาที่ขายตามสูตรเวอร์ชัน ณ เวลาขาย มีสคริปต์จำลอง POS สำหรับเดโม

**Blocked by:** 04, 06

**Status:** ready-for-agent

- [ ] route webhook ตรวจ HMAC (`POS_WEBHOOK_SECRET`) และสิทธิ์ source ต่อสาขา ก่อน parse; ตาราง pos_events, pos_lines, pos_line_movements
- [ ] ฟังก์ชัน `ingest_pos_event`: idempotency key = event_id + line_id + event_type; `sale.completed` ใช้ `explode_menu` + ตัวตัดล็อต; line ที่ตัดไม่ได้บันทึกสถานะ `exception` พร้อมเหตุผล (no_recipe / insufficient_stock / bad_conversion) โดยไม่ตัดบางส่วน — UI คิวอยู่ที่ 12
- [ ] สคริปต์ `pnpm pos:simulate <event_id…>` ส่ง event จาก mock-data/pos-events.json พร้อมลายเซ็น
- [ ] หน้า "รายการขาย POS" ต่อสาขา: event, line, สถานะ, วัตถุดิบที่ตัด
- [ ] S04, S05, S10, S11 ผ่านทุก step; ลายเซ็นผิดได้ 401 และไม่มีข้อมูลถูกบันทึก
