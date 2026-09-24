# 11: ตรวจนับสต็อก และอนุมัติปรับยอด

**What to build:** สร้างใบนับต่อ location กรอกยอดจริงรายล็อต ระบบคำนวณผลต่าง ผลต่างต้องมีเหตุผลและได้รับอนุมัติก่อนปรับยอด (ผู้ส่งอนุมัติของตัวเองไม่ได้)

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] ตาราง stock_counts, stock_count_lines + RLS; ฟังก์ชัน `submit_stock_count` (idempotent, snapshot ยอดระบบ ณ เวลาส่ง) และ `approve_stock_count` / `reject_stock_count` สร้าง movement ประเภท count_adjustment
- [ ] หน้า ใบนับ (สร้างจากล็อตใน location, กรอกยอด, แสดงผลต่าง), หน้าอนุมัติผลต่าง
- [ ] S15 ผ่านทุก step
