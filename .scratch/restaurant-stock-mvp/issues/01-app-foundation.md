# 01: โครงแอปขั้นต่ำ — Next.js + Supabase local ต่อ worktree + login + สิทธิ์ตาม site

**What to build:** ผู้ใช้ตัวอย่างทุกบทบาท login ได้ เห็นเมนูตามบทบาทและเห็นเฉพาะ site ที่ตนสังกัด นักพัฒนาแต่ละ worktree ได้ Supabase local ของตัวเองด้วยคำสั่งเดียว และมี seed/test harness ที่ ticket อื่นต่อยอดได้โดยไม่ต้องแก้ไฟล์ร่วม

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Next.js (App Router, TS) + pnpm + Tailwind v4 ใช้ token จาก DESIGN.md และฟอนต์ตาม `.claude/rules/ui.md` (รวม Noto Serif Thai); scripts `dev` `test` `typecheck` `lint` `e2e` `verify` `db:reset` `sb`
- [x] `pnpm sb <args>` รัน Supabase CLI ด้วย project id และพอร์ตเฉพาะ worktree นั้น และเขียน `.env.local` จาก `supabase status`; สอง worktree รันพร้อมกันได้
- [x] ตาราง sites, locations, app_users, user_roles, user_sites, audit_log พร้อม RLS และ helper `app.*` สำหรับตรวจบทบาท/site
- [x] seed runner โหลด mock-data แบบโมดูลต่อฟีเจอร์ (เพิ่มไฟล์ใหม่ได้โดยไม่แก้ไฟล์เดิม); seed sites, locations, users (login ได้ด้วย `SEED_USER_PASSWORD`)
- [x] หน้า login/logout ภาษาไทย, app shell พร้อมเมนูตามบทบาท และตัวเลือก site ที่แสดงเฉพาะ site ที่มีสิทธิ์
- [x] test harness: Vitest unit, DB integration helper ที่รันคำสั่งในนามผู้ใช้ mock-data ภายใน transaction แล้ว rollback, pgTAP ผ่าน `pnpm sb test db`
- [x] S08 (ส่วน site): U-MGR-SIAM เห็นเฉพาะ BR-SIAM, U-EXEC เห็นทุก site, anon ไม่เห็นอะไร
- [x] `docs/architecture.md` บันทึกโครงโฟลเดอร์ ชื่อไฟล์ migration/seed/test และวิธีเพิ่มฟีเจอร์ใหม่

## Notes

- Conventions for every later ticket: `docs/architecture.md` (layout, command functions as `security definer` + `app.require_role/require_site`, machine error codes, `app.now()`, seed modules, test harness).
- Always use `pnpm sb …` (never bare `supabase`): it targets this worktree's own stack. It also replaces `supabase test db` and `supabase gen types`, which ignore the per-worktree project id in CLI 2.107.
- Only `src/lib/nav.ts` and `src/lib/errors.ts` are shared edit points; everything else a ticket adds is new files.
- Generated types (`pnpm db:types`) are optional; the postgres-meta image may need a first pull.
- Mock users log in with `SEED_USER_PASSWORD` (default `stock-dev-1234`, written by `pnpm sb start`).
