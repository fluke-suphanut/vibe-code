import { describe, expect, it } from "vitest";
import { scenario } from "../helpers/db";

const codes = (rows: { code: string }[]) => rows.map((r) => r.code).sort();

describe("01 site access (S08, site part)", () => {
  it("S08: branch manager sees only their own site and its locations", async () => {
    await scenario(async (s) => {
      const sites = await s.as("U-MGR-SIAM", (sql) => sql<{ code: string }[]>`select code from sites`);
      expect(codes(sites)).toEqual(["BR-SIAM"]);
      const locations = await s.as("U-MGR-SIAM", (sql) => sql<{ code: string }[]>`select code from locations`);
      expect(codes(locations)).toEqual(["SIAM-DRY", "SIAM-FRIDGE"]);
    });
  });

  it("S08: executive sees every site", async () => {
    await scenario(async (s) => {
      const sites = await s.as("U-EXEC", (sql) => sql<{ code: string }[]>`select code from sites`);
      expect(codes(sites)).toEqual(["BR-ARI", "BR-SIAM", "BR-THONGLOR", "CW"]);
    });
  });

  it("S08: anon cannot read sites at all", async () => {
    await scenario(async (s) => {
      await expect(s.as(null, (sql) => sql`select code from sites`)).rejects.toThrow(/permission denied/);
    });
  });

  it("non-admin cannot create a site; admin can, and the change is audited", async () => {
    await scenario(async (s) => {
      await expect(
        s.as("U-MGR-SIAM", (sql) => sql`insert into sites (code, type, name_th) values ('BR-X', 'branch', 'ทดสอบ')`),
      ).rejects.toThrow(/row-level security/);

      await s.as("U-ADMIN", async (sql) => {
        await sql`insert into sites (code, type, name_th) values ('BR-X', 'branch', 'ทดสอบ')`;
        await sql`select app.audit('create', 'site', 'BR-X', 'เปิดสาขาใหม่')`;
      });
      const [log] = await s.admin(
        (sql) => sql`select a.action, u.code as actor from audit_log a join app_users u on u.id = a.actor_id`,
      );
      expect(log).toEqual({ action: "create", actor: "U-ADMIN" });
    });
  });

  it("second central warehouse is rejected", async () => {
    await scenario(async (s) => {
      await expect(
        s.admin((sql) => sql`insert into sites (code, type, name_th) values ('CW2', 'central', 'คลังสอง')`),
      ).rejects.toThrow(/sites_one_central/);
    });
  });

  it("app.now() is frozen at the mock now and app.today() is the Bangkok date", async () => {
    await scenario(async (s) => {
      const [row] = await s.as("U-STAFF-SIAM", (sql) => sql`select app.now()::text as now, app.today()::text as today`);
      expect(row).toEqual({ now: "2026-09-24 03:00:00+00", today: "2026-09-24" });
    });
  });
});
