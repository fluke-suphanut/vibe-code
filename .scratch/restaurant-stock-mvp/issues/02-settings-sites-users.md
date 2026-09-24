# 02: ตั้งค่าสาขา จุดเก็บ ผู้ใช้ และบทบาท

**What to build:** ผู้ดูแลระบบเพิ่ม/แก้ site, location และผู้ใช้ได้ กำหนดบทบาทและ site ที่ผู้ใช้เข้าถึง ทุกการแก้ไขลง audit log พร้อมผู้ทำ เวลา และเหตุผล

**Blocked by:** 01

**Status:** done

- [x] หน้าตั้งค่า site/location: รายการ เพิ่ม แก้ ปิดใช้งาน (ไม่ลบถ้ามีข้อมูลอ้างอิง)
- [x] หน้าผู้ใช้: เชิญ/สร้างผู้ใช้ กำหนดบทบาทหลายบทบาท และ site (หรือทุก site)
- [x] ทุกการแก้ไขสร้าง audit_log ที่มี before/after และเหตุผล; ดูประวัติได้ในหน้าตั้งค่า
- [x] ผู้ที่ไม่ใช่ admin เปิดหน้าหรือเรียก action ไม่ได้ (ทดสอบด้วย U-MGR-SIAM และ U-EXEC)

## Notes

- Master data is written only through admin command functions: `create_site`, `update_site`, `delete_site`, `create_location`, `update_location`, `delete_location`, `create_app_user`, `update_app_user`. Each one requires `admin`, requires a non-blank reason (`reason_required`) and calls `app.audit` with before/after snapshots. Audit entities are `site`, `location` and `app_user`, with actions `create`, `update` and `delete`. The rows have `site_id = null`, so an audit row never blocks deleting a site.
- Authenticated users no longer have `insert`/`update`/`delete` on `sites`, `locations`, `app_users`, `user_roles` or `user_sites`, and ticket 01's admin write policies are dropped. Seeds and tests write these tables as the superuser. `tests/db/01-site-access.test.ts` now creates its site through `create_site`.
- Deleting is refused while anything references the row: the command catches the foreign-key violation and raises `site_in_use` or `location_in_use`. Later tables (lots, ledger, documents) must reference `sites(id)` and `locations(id)` by foreign key, without `on delete cascade`, to keep this protection. Site `code` and `type`, location `code` and `site_id`, and user email cannot be edited. Admins retire a record by deactivating it (`is_active`).
- Admins are global: the settings commands check the role and do not call `require_site`. An admin cannot remove their own admin role or deactivate themselves (`self_lockout_forbidden`).
- Creating a user sets an initial password; there is no email invite. The server action calls the Auth admin API with the service role, and only after `hasAnyRole(admin)`. It then calls `create_app_user` as the admin and deletes the Auth user if that call fails. Deactivating a user also bans the Auth login, and reactivating lifts the ban. An invite flow would need a `/auth/confirm` route.
- `02_harden_default_privileges` fixes two gaps in 01's defaults. First, PUBLIC could execute every `public` function, anon included; function EXECUTE now defaults to nobody in every schema. **Grant `execute` explicitly**, including on any new `app.*` helper used in an RLS policy. Second, `authenticated` could `truncate` any public table, which ignores RLS; that is revoked, now and for new tables. pgTAP `02_settings.sql` checks both across all of `public`.
- UI: `/settings` (admin nav entry) redirects to `/settings/sites`. The tab list for sites, users and history lives in `src/features/settings/forms.tsx` (`TABS`); a later settings screen (POS integration, alert thresholds) adds a tab there. `src/features/settings/stacked.tsx` stacks a table to one column below 768px. `ActionForm` submits in a transition so a refused form keeps its input.
- e2e runs projects and files in parallel against one database. Specs that create rows use per-run codes and clean up. The 01 executive test now checks that the seeded sites are present rather than counting every option.
