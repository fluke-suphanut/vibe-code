import { describe, expect, it } from "vitest";
import { mockUserId } from "../../mock-data";
import { scenario, type Scenario } from "../helpers/db";

type Audit = {
  action: string;
  entity: string;
  entity_id: string;
  reason: string;
  actor: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

const lastAudit = (s: Scenario) =>
  s
    .admin(
      (sql) => sql<Audit[]>`
        select a.action, a.entity, a.entity_id, a.reason, u.code as actor, a.before, a.after
        from audit_log a join app_users u on u.id = a.actor_id
        order by a.id desc limit 1`,
    )
    .then((rows) => rows[0]);

const auditCount = (s: Scenario) =>
  s.admin((sql) => sql<{ n: number }[]>`select count(*)::int as n from audit_log`).then((r) => r[0].n);

/** An auth.users row, as the server action creates through the Auth admin API. */
async function authUser(s: Scenario, email: string): Promise<string> {
  const [row] = await s.admin(
    (sql) => sql<{ id: string }[]>`
      insert into auth.users (id, email, aud, role) values (gen_random_uuid(), ${email}, 'authenticated', 'authenticated')
      returning id`,
  );
  return row.id;
}

const codes = (rows: { code: string }[]) => rows.map((r) => r.code).sort();

describe("02 settings: sites", () => {
  it("admin adds a site; the audit log records actor, reason and after", async () => {
    await scenario(async (s) => {
      const [{ id }] = await s.as(
        "U-ADMIN",
        (sql) => sql`select create_site('br-rama9', 'branch', 'สาขาพระราม 9', 'Asia/Bangkok', false, 'เปิดสาขาใหม่') as id`,
      );
      const [site] = await s.admin((sql) => sql`select code, type, name_th, is_active from sites where id = ${id}`);
      expect(site).toEqual({ code: "BR-RAMA9", type: "branch", name_th: "สาขาพระราม 9", is_active: true });

      const log = await lastAudit(s);
      expect(log).toMatchObject({ action: "create", entity: "site", entity_id: id, reason: "เปิดสาขาใหม่", actor: "U-ADMIN" });
      expect(log.before).toBeNull();
      expect(log.after).toMatchObject({ code: "BR-RAMA9", name_th: "สาขาพระราม 9" });
    });
  });

  it("admin edits and deactivates a site; the audit log has before/after and reason", async () => {
    await scenario(async (s) => {
      const ari = await s.idOf("sites", "BR-ARI");
      await s.as(
        "U-ADMIN",
        (sql) => sql`select update_site(${ari}, 'สาขาอารีย์ (ปิดปรับปรุง)', null, false, false, 'ปิดปรับปรุงร้าน')`,
      );
      const [site] = await s.admin((sql) => sql`select name_th, is_active from sites where id = ${ari}`);
      expect(site).toEqual({ name_th: "สาขาอารีย์ (ปิดปรับปรุง)", is_active: false });

      const log = await lastAudit(s);
      expect(log).toMatchObject({ action: "update", entity: "site", entity_id: ari, reason: "ปิดปรับปรุงร้าน" });
      expect(log.before).toMatchObject({ name_th: "สาขาอารีย์", is_active: true });
      expect(log.after).toMatchObject({ name_th: "สาขาอารีย์ (ปิดปรับปรุง)", is_active: false });
    });
  });

  it("a site with references cannot be deleted; an unreferenced one can, and is audited", async () => {
    await scenario(async (s) => {
      const siam = await s.idOf("sites", "BR-SIAM");
      const before = await auditCount(s);
      await expect(s.as("U-ADMIN", (sql) => sql`select delete_site(${siam}, 'ลบทดสอบ')`)).rejects.toMatchObject({
        message: "site_in_use",
      });
      expect(await auditCount(s)).toBe(before);

      const [{ id }] = await s.as(
        "U-ADMIN",
        (sql) => sql`select create_site('BR-TEMP', 'branch', 'สาขาชั่วคราว', null, false, 'สร้างผิด') as id`,
      );
      await s.as("U-ADMIN", (sql) => sql`select delete_site(${id}, 'สร้างผิดสาขา')`);
      expect(await s.admin((sql) => sql`select 1 from sites where id = ${id}`)).toHaveLength(0);
      const log = await lastAudit(s);
      expect(log).toMatchObject({ action: "delete", entity: "site", entity_id: id, reason: "สร้างผิดสาขา" });
      expect(log.before).toMatchObject({ code: "BR-TEMP" });
      expect(log.after).toBeNull();
    });
  });

  it("rejects a missing reason, a bad or duplicate code, a bad timezone and a second central warehouse", async () => {
    await scenario(async (s) => {
      const cases: [string, string][] = [
        [`select create_site('BR-X', 'branch', 'x', null, false, '  ')`, "reason_required"],
        [`select create_site('BR X!', 'branch', 'x', null, false, 'r')`, "invalid_code"],
        [`select create_site('BR-SIAM', 'branch', 'x', null, false, 'r')`, "duplicate_code"],
        [`select create_site('BR-X', 'branch', 'x', 'Mars/Base', false, 'r')`, "invalid_timezone"],
        [`select create_site('BR-X', 'branch', ' ', null, false, 'r')`, "name_required"],
        [`select create_site('CW2', 'central', 'คลังสอง', null, false, 'r')`, "central_site_exists"],
      ];
      for (const [query, code] of cases) {
        await expect(s.as("U-ADMIN", (sql) => sql.unsafe(query)), query).rejects.toMatchObject({ message: code });
      }
    });
  });
});

describe("02 settings: locations", () => {
  it("admin adds, renames, deactivates and deletes a location, each audited with a reason", async () => {
    await scenario(async (s) => {
      const siam = await s.idOf("sites", "BR-SIAM");
      const [{ id }] = await s.as(
        "U-ADMIN",
        (sql) => sql`select create_location(${siam}, 'SIAM-FREEZER', 'ตู้แช่แข็ง', 'ซื้อตู้ใหม่') as id`,
      );
      expect(await lastAudit(s)).toMatchObject({ action: "create", entity: "location", entity_id: id, reason: "ซื้อตู้ใหม่" });

      await s.as("U-ADMIN", (sql) => sql`select update_location(${id}, 'ตู้แช่แข็งหลังร้าน', false, 'ย้ายตู้')`);
      const upd = await lastAudit(s);
      expect(upd).toMatchObject({ action: "update", reason: "ย้ายตู้" });
      expect(upd.before).toMatchObject({ name_th: "ตู้แช่แข็ง", is_active: true });
      expect(upd.after).toMatchObject({ name_th: "ตู้แช่แข็งหลังร้าน", is_active: false });

      // The branch manager of that site now sees it as inactive.
      const [loc] = await s.as("U-MGR-SIAM", (sql) => sql`select is_active from locations where id = ${id}`);
      expect(loc.is_active).toBe(false);

      await s.as("U-ADMIN", (sql) => sql`select delete_location(${id}, 'ไม่ได้ใช้')`);
      expect(await lastAudit(s)).toMatchObject({ action: "delete", entity: "location", after: null });
    });
  });

  it("a location with references cannot be deleted", async () => {
    await scenario(async (s) => {
      const fridge = await s.idOf("locations", "SIAM-FRIDGE");
      // Stand-in for a later ticket's table (lots, ledger) that references the location; rolled back with the test.
      await s.admin(async (sql) => {
        await sql`create table public.lot_stub_02 (location_id uuid references public.locations (id))`;
        await sql`insert into public.lot_stub_02 values (${fridge})`;
      });
      await expect(s.as("U-ADMIN", (sql) => sql`select delete_location(${fridge}, 'ลบ')`)).rejects.toMatchObject({
        message: "location_in_use",
      });
      await expect(
        s.as("U-ADMIN", (sql) => sql`select create_location(${fridge}, 'X-1', 'x', 'r')`),
      ).rejects.toMatchObject({ message: "not_found" });
    });
  });
});

describe("02 settings: users", () => {
  it("admin creates a user with several roles and chosen sites; RLS then follows that access", async () => {
    await scenario(async (s) => {
      const id = await authUser(s, "new.ari@stock.test");
      const ari = await s.idOf("sites", "BR-ARI");
      const cw = await s.idOf("sites", "CW");
      await s.as(
        "U-ADMIN",
        (sql) => sql`
          select create_app_user(${id}, 'New.Ari@stock.test', 'มานี สาขาอารีย์', null,
            array['branch_manager', 'warehouse_staff']::app_role[], false, array[${ari}, ${cw}]::uuid[], 'พนักงานใหม่')`,
      );

      const log = await lastAudit(s);
      expect(log).toMatchObject({ action: "create", entity: "app_user", entity_id: id, reason: "พนักงานใหม่" });
      expect(log.after).toEqual({
        code: null,
        email: "new.ari@stock.test",
        name_th: "มานี สาขาอารีย์",
        all_sites: false,
        is_active: true,
        roles: ["warehouse_staff", "branch_manager"],
        sites: ["BR-ARI", "CW"],
      });

      const claims = JSON.stringify({ sub: id, role: "authenticated" });
      const sites = await s.admin(async (sql) => {
        await sql`select set_config('request.jwt.claims', ${claims}, true)`;
        await sql`set local role authenticated`;
        const rows = await sql<{ code: string }[]>`select code from sites`;
        await sql`reset role`;
        return rows;
      });
      expect(codes(sites)).toEqual(["BR-ARI", "CW"]);
    });
  });

  it("admin changes roles, grants every site, and deactivates a user; before/after are audited", async () => {
    await scenario(async (s) => {
      const staff = mockUserId("U-STAFF-SIAM");
      await s.as(
        "U-ADMIN",
        (sql) => sql`select update_app_user(${staff}, 'ต้น พนักงานสยาม', array['branch_staff', 'branch_manager']::app_role[],
          true, null, true, 'เลื่อนตำแหน่ง')`,
      );
      const promoted = await lastAudit(s);
      expect(promoted.before).toMatchObject({ roles: ["branch_staff"], sites: ["BR-SIAM"], all_sites: false });
      expect(promoted.after).toMatchObject({ roles: ["branch_manager", "branch_staff"], sites: [], all_sites: true });
      const seen = await s.as("U-STAFF-SIAM", (sql) => sql<{ code: string }[]>`select code from sites`);
      expect(codes(seen)).toEqual(["BR-ARI", "BR-SIAM", "BR-THONGLOR", "CW"]);

      await s.as(
        "U-ADMIN",
        (sql) => sql`select update_app_user(${staff}, 'ต้น พนักงานสยาม', array['branch_staff']::app_role[],
          true, null, false, 'ลาออก')`,
      );
      expect((await lastAudit(s)).after).toMatchObject({ is_active: false });
      expect(await s.as("U-STAFF-SIAM", (sql) => sql`select code from sites`)).toHaveLength(0);
    });
  });

  it("rejects no roles, no sites, a taken email, and an admin locking themselves out", async () => {
    await scenario(async (s) => {
      const siam = await s.idOf("sites", "BR-SIAM");
      const staff = mockUserId("U-STAFF-SIAM");
      const admin = mockUserId("U-ADMIN");
      const fresh = await authUser(s, "fresh@stock.test");
      const cases: [string, string][] = [
        [`select update_app_user('${staff}', 'x', '{}'::app_role[], true, null, true, 'r')`, "roles_required"],
        [`select update_app_user('${staff}', 'x', '{branch_staff}', false, '{}', true, 'r')`, "sites_required"],
        [`select update_app_user('${staff}', 'x', '{branch_staff}', false, '{${siam}}', true, '')`, "reason_required"],
        [`select update_app_user('${admin}', 'x', '{executive}', true, null, true, 'r')`, "self_lockout_forbidden"],
        [`select update_app_user('${admin}', 'x', '{admin}', true, null, false, 'r')`, "self_lockout_forbidden"],
        [`select create_app_user('${fresh}', 'mgr.siam@stock.test', 'x', null, '{branch_staff}', true, null, 'r')`, "email_taken"],
        [`select create_app_user('${fresh}', 'f@stock.test', 'x', 'U-ADMIN', '{branch_staff}', true, null, 'r')`, "duplicate_code"],
        [`select create_app_user(gen_random_uuid(), 'g@stock.test', 'x', null, '{branch_staff}', true, null, 'r')`, "not_found"],
      ];
      for (const [query, code] of cases) {
        await expect(s.as("U-ADMIN", (sql) => sql.unsafe(query)), query).rejects.toMatchObject({ message: code });
      }
    });
  });
});

describe("02 settings: only admin (U-MGR-SIAM, U-EXEC)", () => {
  for (const actor of ["U-MGR-SIAM", "U-EXEC"]) {
    it(`${actor} gets forbidden from every settings command and cannot write the tables directly`, async () => {
      await scenario(async (s) => {
        const siam = await s.idOf("sites", "BR-SIAM");
        const fridge = await s.idOf("locations", "SIAM-FRIDGE");
        const self = mockUserId(actor);
        const staff = mockUserId("U-STAFF-SIAM");
        const commands = [
          `select create_site('BR-X', 'branch', 'x', null, false, 'r')`,
          `select update_site('${siam}', 'x', null, false, false, 'r')`,
          `select delete_site('${siam}', 'r')`,
          `select create_location('${siam}', 'SIAM-X', 'x', 'r')`,
          `select update_location('${fridge}', 'x', false, 'r')`,
          `select delete_location('${fridge}', 'r')`,
          `select create_app_user('${staff}', 'x@stock.test', 'x', null, '{admin}', true, null, 'r')`,
          `select update_app_user('${self}', 'x', '{admin}', true, null, true, 'r')`,
        ];
        for (const query of commands) {
          await expect(s.as(actor, (sql) => sql.unsafe(query)), query).rejects.toMatchObject({ message: "forbidden" });
        }
        const direct = [
          `insert into sites (code, type, name_th) values ('BR-X', 'branch', 'x')`,
          `update sites set name_th = 'x' where id = '${siam}'`,
          `update locations set is_active = false where id = '${fridge}'`,
          `insert into user_roles (user_id, role) values ('${self}', 'admin')`,
          `update app_users set all_sites = true where id = '${self}'`,
          `insert into audit_log (action, entity) values ('x', 'x')`,
        ];
        for (const query of direct) {
          await expect(s.as(actor, (sql) => sql.unsafe(query)), query).rejects.toThrow(/permission denied/);
        }
        const [role] = await s.admin((sql) => sql`select count(*)::int as n from user_roles where role = 'admin'`);
        expect(role.n).toBe(1);
      });
    });
  }

  it("even admin cannot bypass the audited commands with direct writes", async () => {
    await scenario(async (s) => {
      await expect(
        s.as("U-ADMIN", (sql) => sql`insert into sites (code, type, name_th) values ('BR-X', 'branch', 'x')`),
      ).rejects.toThrow(/permission denied/);
      await expect(s.as("U-ADMIN", (sql) => sql`delete from user_roles`)).rejects.toThrow(/permission denied/);
    });
  });

  it("U-MGR-SIAM cannot read other users or the settings history; admin reads both", async () => {
    await scenario(async (s) => {
      const siam = await s.idOf("sites", "BR-SIAM");
      await s.as("U-ADMIN", (sql) => sql`select update_site(${siam}, 'สาขาสยามพารากอน', null, true, true, 'เปลี่ยนชื่อ')`);

      const users = await s.as("U-MGR-SIAM", (sql) => sql<{ code: string }[]>`select code from app_users`);
      expect(codes(users)).toEqual(["U-MGR-SIAM"]);
      expect(await s.as("U-MGR-SIAM", (sql) => sql`select 1 from audit_log where entity = 'site'`)).toHaveLength(0);

      expect(await s.as("U-ADMIN", (sql) => sql`select 1 from app_users`)).toHaveLength(10);
      expect(await s.as("U-ADMIN", (sql) => sql`select 1 from audit_log where entity = 'site'`)).toHaveLength(1);
    });
  });
});
