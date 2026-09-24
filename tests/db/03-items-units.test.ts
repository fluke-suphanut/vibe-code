import { describe, expect, it } from "vitest";
import { mock } from "../../mock-data";
import { toBase, type ItemUnits } from "../../src/lib/units";
import { scenario, type Scenario } from "../helpers/db";

const item = (code: string) => {
  const i = mock.master.items.find((x) => x.code === code);
  if (!i) throw new Error(`unknown mock item ${code}`);
  return i;
};
const unitOf = (code: string, match: RegExp) => {
  const u = item(code).units.find((x) => match.test(x.unit));
  if (!u) throw new Error(`no unit ${match} on ${code}`);
  return u;
};

async function toBaseSql(s: Scenario, user: string, itemCode: string, qty: number | string, unit: string) {
  const id = await s.idOf("items", itemCode);
  const [row] = await s.as(
    user,
    (sql) => sql`select public.to_base(${id}::uuid, ${String(qty)}::numeric, ${unit}::text) as q`,
  );
  return Number(row.q);
}

const createArgs = (sql: Parameters<Parameters<Scenario["as"]>[1]>[0], code: string) =>
  sql`select public.create_item(${code}, 'ผงกะหรี่', 'เครื่องปรุง', 'g', 'FIFO', 'dry', 365, 1000, 200) as id`;

describe("03 items and unit conversions", () => {
  it("03: seed loads all 26 items from mock-data with their policy, reorder points and units", async () => {
    await scenario(async (s) => {
      const items = await s.admin(
        (sql) => sql<
          {
            code: string;
            base_unit: string;
            lot_policy: string;
            storage: string;
            shelf_life_days: number;
            reorder_point_central: string;
            reorder_point_branch: string;
            units: { unit: string; to_base: number }[];
          }[]
        >`
          select i.code, i.base_unit, i.lot_policy, i.storage, i.shelf_life_days,
                 i.reorder_point_central, i.reorder_point_branch,
                 coalesce(jsonb_agg(jsonb_build_object('unit', u.unit, 'to_base', u.to_base) order by u.to_base, u.unit)
                          filter (where u.id is not null), '[]') as units
            from items i left join item_units u on u.item_id = i.id
           group by i.id order by i.code`,
      );
      expect(items).toHaveLength(mock.master.items.length);
      expect(items).toHaveLength(26);
      for (const row of items) {
        const m = item(row.code);
        expect(row).toMatchObject({
          base_unit: m.base_unit,
          lot_policy: m.lot_policy,
          storage: m.storage,
          shelf_life_days: m.shelf_life_days,
        });
        expect(Number(row.reorder_point_central)).toBe(m.reorder_point.central);
        expect(Number(row.reorder_point_branch)).toBe(m.reorder_point.branch);
        const byUnit = (a: { unit: string }, b: { unit: string }) => a.unit.localeCompare(b.unit);
        expect(row.units.map((u) => ({ unit: u.unit, to_base: Number(u.to_base) })).sort(byUnit)).toEqual(
          [...m.units].sort(byUnit),
        );
      }
    });
  });

  it("03: every signed-in user can read items and units; anon cannot", async () => {
    await scenario(async (s) => {
      for (const u of mock.master.users) {
        const [row] = await s.as(
          u.code,
          (sql) =>
            sql`select (select count(*) from items)::int as items, (select count(*) from item_units)::int as units`,
        );
        expect(row, u.code).toEqual({
          items: 26,
          units: mock.master.items.reduce((n, i) => n + i.units.length, 0),
        });
      }
      await expect(s.as(null, (sql) => sql`select 1 from items`)).rejects.toThrow(/permission denied/);
      await expect(s.as(null, (sql) => sql`select 1 from item_units`)).rejects.toThrow(/permission denied/);
    });
  });

  it("03: ลัง 12 ขวด of fish sauce is 8400 ml", async () => {
    await scenario(async (s) => {
      const u = unitOf("FISH-SAUCE", /^ลัง 12 ขวด$/);
      expect(u.to_base).toBe(8400);
      expect(await toBaseSql(s, "U-STAFF-SIAM", "FISH-SAUCE", 1, u.unit)).toBe(8400);
      expect(await toBaseSql(s, "U-STAFF-SIAM", "FISH-SAUCE", 2, u.unit)).toBe(16800);
    });
  });

  it("03: แผง of eggs is 30 pieces", async () => {
    await scenario(async (s) => {
      expect(await toBaseSql(s, "U-WH", "EGG", 1, "แผง")).toBe(30);
      expect(await toBaseSql(s, "U-WH", "EGG", 3, "แผง")).toBe(90);
    });
  });

  it("03: the base unit converts at 1", async () => {
    await scenario(async (s) => {
      expect(await toBaseSql(s, "U-WH", "FISH-SAUCE", 250, "ml")).toBe(250);
      expect(await toBaseSql(s, "U-WH", "EGG", 7, "pc")).toBe(7);
    });
  });

  it("03: a wrong unit is rejected with unknown_unit, never converted to zero", async () => {
    await scenario(async (s) => {
      // A unit the item does not have, another base unit, a unit that belongs to a different item, a typo.
      for (const [code, unit] of [
        ["FISH-SAUCE", "แผง"],
        ["FISH-SAUCE", "g"],
        ["FISH-SAUCE", "ขวด 600 มล."], // oyster sauce's bottle
        ["EGG", "kg"],
        ["EGG", "แผง "],
      ] as const) {
        await expect(toBaseSql(s, "U-WH", code, 1, unit), `${code} / ${unit}`).rejects.toThrow(/^unknown_unit$/);
      }
      await expect(s.as("U-WH", (sql) => sql`select public.to_base(gen_random_uuid(), 1, 'kg')`)).rejects.toThrow(
        /^not_found$/,
      );
      const egg = await s.idOf("items", "EGG");
      await expect(s.as("U-WH", (sql) => sql`select public.to_base(${egg}::uuid, null, 'แผง')`)).rejects.toThrow(
        /^invalid_input$/,
      );
    });
  });

  it("03: SQL to_base and TS toBase agree for every item, unit and quantity", async () => {
    await scenario(async (s) => {
      const quantities = ["1", "2.5", "0.3333", "12.34567", "0.00005", "-1.5", "1000"];
      const cases = mock.master.items.flatMap((i) =>
        [i.base_unit, ...i.units.map((u) => u.unit)].flatMap((unit) => quantities.map((qty) => ({ i, unit, qty }))),
      );
      const rows = await s.as(
        "U-MGR-SIAM",
        (sql) => sql<{ code: string; unit: string; qty: string; q: string }[]>`
          select c.code, c.unit, c.qty, public.to_base(i.id, c.qty::numeric, c.unit)::text as q
            from jsonb_to_recordset(${sql.json(cases.map((c) => ({ code: c.i.code, unit: c.unit, qty: c.qty })))})
                 as c(code text, unit text, qty text)
            join items i on i.code = c.code`,
      );
      expect(rows).toHaveLength(cases.length);
      for (const row of rows) {
        const m = item(row.code);
        const ts = toBase({ base_unit: m.base_unit, units: m.units } as ItemUnits, row.qty, row.unit);
        expect(ts, `${row.code} ${row.qty} ${row.unit}`).toBe(Number(row.q));
      }
    });
  });

  it("03: only admin can create or change items and units", async () => {
    await scenario(async (s) => {
      const egg = await s.idOf("items", "EGG");
      for (const user of ["U-PURCH", "U-WH", "U-MGR-SIAM", "U-EXEC", "U-APPROVER"]) {
        await expect(
          s.as(user, (sql) => createArgs(sql, "CURRY-POWDER")),
          user,
        ).rejects.toThrow(/^forbidden$/);
        await expect(
          s.as(user, (sql) => sql`select public.save_item_unit(${egg}::uuid, 'ลัง 12 แผง', 360)`),
          user,
        ).rejects.toThrow(/^forbidden$/);
        await expect(
          s.as(user, (sql) => sql`select public.delete_item_unit(${egg}::uuid, 'แผง')`),
          user,
        ).rejects.toThrow(/^forbidden$/);
        await expect(
          s.as(user, (sql) => sql`update items set lot_policy = 'FIFO' where code = 'EGG'`),
          user,
        ).rejects.toThrow(/permission denied/);
        await expect(
          s.as(user, (sql) => sql`insert into item_units (item_id, unit, to_base) values (${egg}, 'x', 1)`),
          user,
        ).rejects.toThrow(/permission denied/);
      }
      // Admins also write only through the command functions.
      await expect(
        s.as("U-ADMIN", (sql) => sql`update items set lot_policy = 'FIFO' where code = 'EGG'`),
      ).rejects.toThrow(/permission denied/);
      const [row] = await s.admin(
        (sql) =>
          sql`select lot_policy, (select count(*)::int from item_units where item_id = ${egg}) as units from items where code = 'EGG'`,
      );
      expect(row).toEqual({ lot_policy: "FEFO", units: 1 });
    });
  });

  it("03: admin creates an item with units, edits it, and every change is audited", async () => {
    await scenario(async (s) => {
      const [{ id }] = await s.as("U-ADMIN", (sql) => createArgs(sql, "curry-powder"));
      await s.as("U-ADMIN", async (sql) => {
        await sql`select public.save_item_unit(${id}::uuid, 'ถุง 500 ก.', 500)`;
        await sql`select public.save_item_unit(${id}::uuid, 'kg', 1000)`;
        await sql`select public.save_item_unit(${id}::uuid, 'ถุง 500 ก.', 450, 'ผู้ขายเปลี่ยนขนาดถุง')`;
        await sql`select public.delete_item_unit(${id}::uuid, 'kg')`;
        await sql`select public.update_item(${id}::uuid, 'ผงกะหรี่ญี่ปุ่น', 'เครื่องปรุง', 'FEFO', 'dry', 180, 1500, 300, true, 'เปลี่ยนสูตร')`;
      });

      const [saved] = await s.admin((sql) => sql`select * from items where id = ${id}`);
      expect(saved).toMatchObject({
        code: "CURRY-POWDER",
        name_th: "ผงกะหรี่ญี่ปุ่น",
        base_unit: "g",
        lot_policy: "FEFO",
        shelf_life_days: 180,
        is_active: true,
      });
      expect(Number(saved.reorder_point_central)).toBe(1500);
      expect(new Date(saved.updated_at).toISOString()).toBe(new Date(mock.scenarios.now).toISOString());
      expect(await toBaseSql(s, "U-STAFF-SIAM", "CURRY-POWDER", 2, "ถุง 500 ก.")).toBe(900);
      await expect(toBaseSql(s, "U-STAFF-SIAM", "CURRY-POWDER", 1, "kg")).rejects.toThrow(/^unknown_unit$/);

      const log = await s.admin(
        (sql) => sql`
          select a.action, a.reason, u.code as actor, a.after->>'name_th' as name
            from audit_log a join app_users u on u.id = a.actor_id
           where a.entity = 'item' and a.entity_id = 'CURRY-POWDER' order by a.id`,
      );
      expect(log.map((l) => l.action)).toEqual([
        "create",
        "save_unit",
        "save_unit",
        "save_unit",
        "delete_unit",
        "update",
      ]);
      expect(log.every((l) => l.actor === "U-ADMIN")).toBe(true);
      expect(log[3].reason).toBe("ผู้ขายเปลี่ยนขนาดถุง");
      expect(log[5]).toMatchObject({ reason: "เปลี่ยนสูตร", name: "ผงกะหรี่ญี่ปุ่น" });
    });
  });

  it("03: admin can deactivate an item; it stays readable and convertible", async () => {
    await scenario(async (s) => {
      const id = await s.idOf("items", "PEANUT");
      await s.as(
        "U-ADMIN",
        (sql) =>
          sql`select public.update_item(${id}::uuid, 'ถั่วลิสงคั่ว', 'ของแห้ง', 'FIFO', 'dry', 120, 2000, 300, false, 'เลิกใช้')`,
      );
      const [row] = await s.as("U-MGR-SIAM", (sql) => sql`select is_active from items where code = 'PEANUT'`);
      expect(row.is_active).toBe(false);
      expect(await toBaseSql(s, "U-MGR-SIAM", "PEANUT", 1, "kg")).toBe(1000);
    });
  });

  it("03: invalid item and unit input is rejected with machine codes", async () => {
    await scenario(async (s) => {
      const egg = await s.idOf("items", "EGG");
      await expect(s.as("U-ADMIN", (sql) => createArgs(sql, "EGG"))).rejects.toThrow(/^duplicate_code$/);
      await expect(s.as("U-ADMIN", (sql) => createArgs(sql, "bad code!"))).rejects.toThrow(/^invalid_input$/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.create_item('X-1', 'x', 'y', 'g', 'FIFO', 'dry', 0, 0, 0)`),
      ).rejects.toThrow(/^invalid_input$/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.create_item('X-1', ' ', 'y', 'g', 'FIFO', 'dry', 3, 0, 0)`),
      ).rejects.toThrow(/^invalid_input$/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.create_item('X-1', 'x', 'y', 'g', 'FIFO', 'dry', 3, -1, 0)`),
      ).rejects.toThrow(/^invalid_input$/);
      for (const [unit, factor, code] of [
        ["pc", 1, "unit_is_base"],
        ["ลัง", 0, "invalid_conversion"],
        ["ลัง", -30, "invalid_conversion"],
        [" ", 30, "invalid_input"],
      ] as const) {
        await expect(
          s.as("U-ADMIN", (sql) => sql`select public.save_item_unit(${egg}::uuid, ${unit}, ${factor})`),
        ).rejects.toThrow(new RegExp(`^${code}$`));
      }
      await expect(s.as("U-ADMIN", (sql) => sql`select public.delete_item_unit(${egg}::uuid, 'ลัง')`)).rejects.toThrow(
        /^unknown_unit$/,
      );
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.save_item_unit(gen_random_uuid(), 'ลัง', 30)`),
      ).rejects.toThrow(/^not_found$/);
    });
  });
});
