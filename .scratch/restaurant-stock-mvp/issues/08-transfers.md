# 08: เติมสาขา — คำขอ อนุมัติ จัดของ ส่ง รับ และส่วนต่าง

**What to build:** สาขาขอเติมสินค้า คลังกลางอนุมัติและจัดของตามกติกาล็อต ยืนยันส่ง (ยอดไปอยู่ระหว่างขนส่ง) สาขายืนยันจำนวนรับ ส่วนต่างแสดงเพื่อสอบสวน

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] ตาราง replenishment_requests(+lines), transfers(+lines, lot picks), transfer_discrepancies + RLS (สาขาเห็นเฉพาะของตน คลังเห็นทั้งหมด); seed คำขอ 2 ใบจาก mock-data
- [ ] ฟังก์ชัน submit/approve request, `ship_transfer`, `receive_transfer` (idempotent) ใช้ตัวตัดล็อตของ 04; in transit ไม่อยู่ในยอดของทั้งสองฝั่ง
- [ ] หน้า คำขอเติม (สาขา), คิวจัดของ/ส่ง (คลัง) พร้อมล็อตที่เลือก, รับโอน (สาขา) และรายการส่วนต่าง
- [ ] S03 ผ่านทุก step
