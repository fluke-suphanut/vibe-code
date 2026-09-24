# 06: สูตรอาหารแบบมีเวอร์ชัน และการจับคู่เมนู POS

**What to build:** ผู้ดูแลสร้างสูตรที่มีเวอร์ชันและวันเริ่มใช้ ใส่ส่วนผสมเป็นหน่วยใช้ จับคู่รหัสเมนู/ตัวเลือก POS กับสูตร และระบบคำนวณวัตถุดิบที่ต้องใช้ของเมนูใด ๆ ณ เวลาใดก็ได้

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] ตาราง recipes, recipe_versions, recipe_ingredients, recipe_options, recipe_option_adjustments (add/remove/replace), pos_menus + RLS; seed จาก mock-data/recipes.json
- [ ] ฟังก์ชัน `explode_menu(menu_code, option_codes, qty, at)` คืนรายการวัตถุดิบหน่วยฐาน หรือ error `no_recipe`
- [ ] หน้า สูตร (รายการ, เวอร์ชัน, ส่วนผสม, ตัวเลือก), สร้างเวอร์ชันใหม่ด้วยวันเริ่มใช้ (ไม่แก้เวอร์ชันเก่าที่เริ่มใช้แล้ว), หน้าเมนู POS ที่ยังไม่มีสูตร
- [ ] เทสต์: ตัวเลขใน S10 (v1 ก่อน / v2 หลัง 2026-09-23T17:00Z) และ S11 (ไข่ดาว, เปลี่ยนเป็นไก่, ไม่ใส่ถั่ว) ตรงกับ `expect.deducted`; M999 ได้ `no_recipe`
