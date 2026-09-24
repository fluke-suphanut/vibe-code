import { describe, expect, it } from "vitest";
import { mock, posEvent, scenario as mockScenario } from "../../mock-data";
import { scenario, type Scenario } from "../helpers/db";

type Tx = Parameters<Parameters<Scenario["as"]>[1]>[0];
type Exploded = { recipe_code: string; version: number; item_code: string; base_unit: string; qty: string };

const explode = (sql: Tx, menu: string, options: string[], qty: number | string, at: string) =>
  sql<Exploded[]>`
    select recipe_code, version, item_code, base_unit::text, qty::text
      from public.explode_menu(${menu}, ${sql.array(options)}::text[], ${String(qty)}::numeric, ${at}::timestamptz)`;

const asMap = (rows: Exploded[]) => Object.fromEntries(rows.map((r) => [r.item_code, Number(r.qty)]));

/** Sum explode_menu over every line of a mock POS event at its sale time, like ingest will. */
async function explodeEvent(s: Scenario, user: string, eventId: string) {
  const e = posEvent(eventId);
  const total: Record<string, number> = {};
  const versions: Record<string, number> = {};
  for (const line of e.lines) {
    const rows = await s.as(user, (sql) => explode(sql, line.menu_code, line.options, line.qty, e.occurred_at));
    for (const r of rows) {
      total[r.item_code] = Math.round(((total[r.item_code] ?? 0) + Number(r.qty)) * 10000) / 10000;
      versions[r.recipe_code] = r.version;
    }
  }
  return { total, versions };
}

type Step = { input?: Record<string, unknown>; expect?: Record<string, unknown> };
const deducted = (step: Step) => (step.expect!.deducted as { items: Record<string, number> }).items;

const recipe = (code: string) => {
  const r = mock.recipes.recipes.find((x) => x.code === code);
  if (!r) throw new Error(`unknown mock recipe ${code}`);
  return r;
};

// A version that starts one hour after the frozen mock now: not yet effective, so still editable.
const FUTURE = new Date(Date.parse(mock.scenarios.now) + 3600_000).toISOString();
const LATER = new Date(Date.parse(mock.scenarios.now) + 2 * 86400_000).toISOString();

const createRecipe = async (s: Scenario, code = "R-TEST-CURRY") => {
  const [{ id }] = await s.as("U-ADMIN", (sql) => sql`select public.create_recipe(${code}, 'แกงทดสอบ') as id`);
  return id as string;
};
const ingredients = (sql: Tx, list: { item: string; qty: number | string; unit?: string }[]) => sql.json(list);

describe("06 recipes and POS menu mapping", () => {
  it("06: seed loads every recipe version, ingredient, option and POS menu from mock-data/recipes.json", async () => {
    await scenario(async (s) => {
      const versions = await s.admin(
        (sql) => sql<{ recipe: string; version: number; effective_from: Date; ingredients: Record<string, number> }[]>`
          select r.code as recipe, v.version, v.effective_from,
                 jsonb_object_agg(i.code, g.qty) as ingredients
            from recipes r join recipe_versions v on v.recipe_id = r.id
            join recipe_ingredients g on g.recipe_version_id = v.id join items i on i.id = g.item_id
           group by r.code, v.version, v.effective_from order by r.code, v.version`,
      );
      const expected = mock.recipes.recipes.flatMap((r) => r.versions.map((v) => ({ r, v })));
      expect(versions).toHaveLength(expected.length);
      for (const { r, v } of expected) {
        const row = versions.find((x) => x.recipe === r.code && x.version === v.version);
        expect(row, `${r.code} v${v.version}`).toBeDefined();
        expect(row!.effective_from.toISOString()).toBe(new Date(v.effective_from).toISOString());
        expect(Object.fromEntries(Object.entries(row!.ingredients).map(([k, q]) => [k, Number(q)]))).toEqual(
          Object.fromEntries(v.ingredients.map((g) => [g.item, g.qty])),
        );
      }

      const options = await s.admin(
        (sql) => sql<{ recipe: string; code: string; adjustments: { type: string; item: string; to: string | null; qty: string | null }[] }[]>`
          select r.code as recipe, o.pos_option_code as code,
                 jsonb_agg(jsonb_build_object('type', a.type, 'item', i.code, 'to', t.code, 'qty', a.qty) order by a.position) as adjustments
            from recipe_options o join recipes r on r.id = o.recipe_id
            join recipe_option_adjustments a on a.recipe_option_id = o.id
            join items i on i.id = a.item_id left join items t on t.id = a.replace_item_id
           group by r.code, o.pos_option_code`,
      );
      const expectedOptions = mock.recipes.recipes.flatMap((r) => r.options.map((o) => ({ r, o })));
      expect(options).toHaveLength(expectedOptions.length);
      for (const { r, o } of expectedOptions) {
        const row = options.find((x) => x.recipe === r.code && x.code === o.pos_option_code)!;
        expect(
          row.adjustments.map((a) =>
            a.type === "add"
              ? { type: "add", item: a.item, qty: Number(a.qty) }
              : a.type === "remove"
                ? { type: "remove", item: a.item }
                : { type: "replace", from: a.item, to: a.to },
          ),
          `${r.code}/${o.pos_option_code}`,
        ).toEqual(o.adjustments);
      }

      const menus = await s.admin(
        (sql) => sql<{ code: string; recipe: string | null; price: string }[]>`
          select m.pos_menu_code as code, r.code as recipe, m.price_thb::text as price
            from pos_menus m left join recipes r on r.id = m.recipe_id order by m.pos_menu_code`,
      );
      expect(menus.map((m) => ({ ...m, price: Number(m.price) }))).toEqual(
        mock.recipes.menus.map((m) => ({ code: m.pos_menu_code, recipe: m.recipe, price: m.price_thb })),
      );
    });
  });

  it("06: every signed-in user can read recipes and menus; anon cannot", async () => {
    await scenario(async (s) => {
      for (const u of mock.master.users) {
        const [row] = await s.as(
          u.code,
          (sql) => sql`
            select (select count(*) from recipes)::int as recipes, (select count(*) from recipe_versions)::int as versions,
                   (select count(*) from recipe_ingredients)::int > 0 as ingredients,
                   (select count(*) from recipe_options)::int as options,
                   (select count(*) from recipe_option_adjustments)::int > 0 as adjustments,
                   (select count(*) from pos_menus)::int as menus`,
        );
        expect(row, u.code).toEqual({
          recipes: mock.recipes.recipes.length,
          versions: mock.recipes.recipes.reduce((n, r) => n + r.versions.length, 0),
          ingredients: true,
          options: mock.recipes.recipes.reduce((n, r) => n + r.options.length, 0),
          adjustments: true,
          menus: mock.recipes.menus.length,
        });
      }
      for (const table of [
        "recipes",
        "recipe_versions",
        "recipe_ingredients",
        "recipe_options",
        "recipe_option_adjustments",
        "pos_menus",
      ]) {
        await expect(s.as(null, (sql) => sql`select 1 from ${sql("public." + table)}`), table).rejects.toThrow(
          /permission denied/,
        );
      }
      await expect(
        s.as(null, (sql) => explode(sql, "M001", [], 1, mock.scenarios.now)),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("S10: a sale before 2026-09-23T17:00Z explodes with v1, a sale after with v2", async () => {
    const [before, after] = mockScenario("S10").steps as Step[];
    await scenario(async (s) => {
      const v1 = await explodeEvent(s, "U-MGR-SIAM", before.input!.event as string);
      expect(v1.versions).toEqual(before.expect!.recipe_version);
      expect(v1.total).toEqual(deducted(before));

      const v2 = await explodeEvent(s, "U-MGR-SIAM", after.input!.event as string);
      expect(v2.versions).toEqual(after.expect!.recipe_version);
      expect(v2.total).toEqual(deducted(after));
    });
  });

  it("S10: the version boundary is effective_from itself, whatever the clock says", async () => {
    const v2 = recipe("R-KAPRAO").versions.find((v) => v.version === 2)!;
    const start = Date.parse(v2.effective_from);
    await scenario(async (s) => {
      // The frozen clock is after v2 started; a late event still gets the version at its sale time.
      const at = (ms: number) => new Date(ms).toISOString();
      const [justBefore] = await s.as("U-STAFF-SIAM", (sql) => explode(sql, "M001", [], 1, at(start - 1)));
      const [exactly] = await s.as("U-STAFF-SIAM", (sql) => explode(sql, "M001", [], 1, at(start)));
      expect(justBefore.version).toBe(1);
      expect(exactly.version).toBe(2);
      // Omitting the time means app.now().
      const rows = await s.as("U-STAFF-SIAM", (sql) => sql`select version from public.explode_menu('M001', '{}', 1)`);
      expect(rows[0].version).toBe(2);
    });
  });

  it("S11: ไข่ดาว + เปลี่ยนเป็นไก่ and ไม่ใส่ถั่ว give exactly the expected ingredients", async () => {
    const [step] = mockScenario("S11").steps as Step[];
    await scenario(async (s) => {
      const { total } = await explodeEvent(s, "U-MGR-SIAM", step.input!.event as string);
      expect(total).toEqual(deducted(step));
      for (const item of step.expect!.not_deducted as string[]) expect(total).not.toHaveProperty(item);
    });
  });

  it("S11: each option on its own: add, replace, remove", async () => {
    const at = posEvent("E-1002").occurred_at;
    await scenario(async (s) => {
      const base = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", [], 1, at)));
      const egg = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", ["OPT-EGG"], 1, at)));
      expect(egg).toEqual({ ...base, EGG: 1, "VEG-OIL": base["VEG-OIL"] + 20 });

      const chicken = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", ["OPT-CHICKEN"], 1, at)));
      const { "PORK-MINCED": pork, ...rest } = base;
      expect(chicken).toEqual({ ...rest, "CHICKEN-BREAST": pork });

      // Options apply in the order sent: extra pork after the swap stays pork.
      const swapThenExtra = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", ["OPT-CHICKEN", "OPT-EXTRA"], 1, at)));
      expect(swapThenExtra).toMatchObject({ "CHICKEN-BREAST": pork, "PORK-MINCED": 50 });
      const extraThenSwap = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", ["OPT-EXTRA", "OPT-CHICKEN"], 1, at)));
      expect(extraThenSwap).toMatchObject({ "CHICKEN-BREAST": pork + 50 });
      expect(extraThenSwap).not.toHaveProperty("PORK-MINCED");

      const noPeanut = asMap(await s.as("U-WH", (sql) => explode(sql, "M002", ["OPT-NO-PEANUT"], 1, at)));
      expect(noPeanut).not.toHaveProperty("PEANUT");
      expect(Object.keys(noPeanut)).toHaveLength(recipe("R-PADTHAI").versions[0].ingredients.length - 1);
    });
  });

  it("§8.4: 2 dishes at 150 g each explode to 300 g, fractions keep 4 decimals", async () => {
    await scenario(async (s) => {
      const two = asMap(await s.as("U-MGR-SIAM", (sql) => explode(sql, "M001", [], 2, posEvent("E-1005").occurred_at)));
      expect(two["PORK-MINCED"]).toBe(300);
      const [lime] = await s.as(
        "U-MGR-SIAM",
        (sql) => sql`select qty::text from public.explode_menu('M005', '{}', 3, ${mock.scenarios.now}::timestamptz) where item_code = 'LIME'`,
      );
      expect(lime.qty).toBe("0.7500");
    });
  });

  it("06: M999 (unmapped) gets no_recipe, as do unknown menus, foreign options and sales before any version", async () => {
    await scenario(async (s) => {
      const at = posEvent("E-1004").occurred_at;
      await expect(s.as("U-MGR-SIAM", (sql) => explode(sql, "M999", [], 1, at))).rejects.toThrow(/^no_recipe$/);
      await expect(s.as("U-MGR-SIAM", (sql) => explode(sql, "M404", [], 1, at))).rejects.toThrow(/^no_recipe$/);
      // OPT-NO-PEANUT belongs to ผัดไทย, not กะเพรา.
      await expect(s.as("U-MGR-SIAM", (sql) => explode(sql, "M001", ["OPT-NO-PEANUT"], 1, at))).rejects.toThrow(
        /^no_recipe$/,
      );
      await expect(
        s.as("U-MGR-SIAM", (sql) => explode(sql, "M001", [], 1, "2025-12-31T23:59:59Z")),
      ).rejects.toThrow(/^no_recipe$/);
      await expect(s.as("U-MGR-SIAM", (sql) => explode(sql, "M001", [], 0, at))).rejects.toThrow(/^invalid_input$/);
    });
  });

  it("06: the unmapped-menu list shows M999 until it is mapped (S09 step 2 map_menu)", async () => {
    const mapStep = mockScenario("S09").steps.find((x) => x.command === "map_menu")!;
    const { pos_menu_code: menu, recipe: recipeCode } = mapStep.input as { pos_menu_code: string; recipe: string };
    await scenario(async (s) => {
      const unmapped = () => s.as("U-EXEC", (sql) => sql`select pos_menu_code from pos_menus where recipe_id is null`);
      expect((await unmapped()).map((r) => r.pos_menu_code)).toEqual(
        mock.recipes.menus.filter((m) => !m.recipe).map((m) => m.pos_menu_code),
      );

      const recipeId = await s.idOf("recipes", recipeCode);
      await expect(
        s.as("U-MGR-SIAM", (sql) => sql`select public.map_menu(${menu}, ${recipeId}::uuid)`),
      ).rejects.toThrow(/^forbidden$/);
      await s.as(mapStep.actor, (sql) => sql`select public.map_menu(${menu}, ${recipeId}::uuid, 'จับคู่จากคิวผิดพลาด')`);
      expect(await unmapped()).toEqual([]);

      const omelette = asMap(await s.as("U-MGR-SIAM", (sql) => explode(sql, menu, [], 1, posEvent("E-1004").occurred_at)));
      expect(omelette).toEqual(
        Object.fromEntries(recipe(recipeCode).versions[0].ingredients.map((g) => [g.item, g.qty])),
      );

      // A menu code the POS sent that we did not know yet is created by mapping it.
      await s.as("U-ADMIN", (sql) => sql`select public.map_menu('M777', ${recipeId}::uuid)`);
      const [created] = await s.admin((sql) => sql`select name_th, recipe_id from pos_menus where pos_menu_code = 'M777'`);
      expect(created).toEqual({ name_th: "M777", recipe_id: recipeId });
      // Changing or removing an existing mapping needs a reason (spec §3).
      const rice = await s.idOf("recipes", "R-RICE");
      for (const reason of [null, "  "]) {
        await expect(
          s.as("U-ADMIN", (sql) => sql`select public.map_menu('M777', null, ${reason})`),
        ).rejects.toThrow(/^reason_required$/);
        await expect(
          s.as("U-ADMIN", (sql) => sql`select public.map_menu(${menu}, ${rice}::uuid, ${reason})`),
        ).rejects.toThrow(/^reason_required$/);
      }
      // Unmapping puts it back on the list.
      await s.as("U-ADMIN", (sql) => sql`select public.map_menu('M777', null, 'เมนูเลิกขาย')`);
      expect((await unmapped()).map((r) => r.pos_menu_code)).toEqual(["M777"]);

      const log = await s.admin(
        (sql) => sql`select entity_id, action, reason, before->>'recipe_code' as before, after->>'recipe_code' as after
                       from audit_log where entity = 'pos_menu' order by id`,
      );
      expect(log).toEqual([
        { entity_id: menu, action: "map", reason: "จับคู่จากคิวผิดพลาด", before: null, after: recipeCode },
        { entity_id: "M777", action: "map", reason: null, before: null, after: recipeCode },
        { entity_id: "M777", action: "map", reason: "เมนูเลิกขาย", before: recipeCode, after: null },
      ]);
    });
  });

  it("06: admin saves POS menus with name and price", async () => {
    await scenario(async (s) => {
      const rice = await s.idOf("recipes", "R-RICE");
      await s.as("U-ADMIN", (sql) => sql`select public.save_pos_menu('M010', 'ข้าวสวยใหญ่', 20, ${rice}::uuid)`);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.save_pos_menu('M010', 'ข้าวสวยจัมโบ้', 25, ${rice}::uuid)`),
      ).rejects.toThrow(/^reason_required$/);
      await s.as("U-ADMIN", (sql) => sql`select public.save_pos_menu('M010', 'ข้าวสวยจัมโบ้', 25, ${rice}::uuid, 'ขึ้นราคา')`);
      const [audit] = await s.admin(
        (sql) => sql`select reason from audit_log where entity = 'pos_menu' and entity_id = 'M010' order by id desc limit 1`,
      );
      expect(audit.reason).toBe("ขึ้นราคา");
      const [m] = await s.admin((sql) => sql`select name_th, price_thb::text as price from pos_menus where pos_menu_code = 'M010'`);
      expect(m).toEqual({ name_th: "ข้าวสวยจัมโบ้", price: "25.0000" });
      expect(asMap(await s.as("U-WH", (sql) => explode(sql, "M010", [], 1, mock.scenarios.now)))).toEqual({
        "JASMINE-RICE": 90,
      });
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.save_pos_menu('M011', '', 20, null)`),
      ).rejects.toThrow(/^invalid_input$/);
      await expect(
        s.as("U-WH", (sql) => sql`select public.save_pos_menu('M011', 'x', 20, null)`),
      ).rejects.toThrow(/^forbidden$/);
    });
  });

  it("06: admin creates a recipe and a version entered in usage units, stored in base units", async () => {
    await scenario(async (s) => {
      const id = await createRecipe(s);
      await s.as(
        "U-ADMIN",
        (sql) => sql`select public.create_recipe_version(${id}::uuid, ${FUTURE}::timestamptz, ${ingredients(sql, [
          { item: "CHICKEN-BREAST", qty: 0.12, unit: "kg" },
          { item: "COCONUT-MILK", qty: 0.25, unit: "กล่อง 1 ลิตร" },
          { item: "EGG", qty: 1 },
          { item: "FISH-SAUCE", qty: 15, unit: "ml" },
        ])})`,
      );
      const rows = await s.admin(
        (sql) => sql`select i.code, g.qty::text, g.entered_qty::text, g.entered_unit, v.version
                       from recipe_ingredients g join recipe_versions v on v.id = g.recipe_version_id
                       join items i on i.id = g.item_id where v.recipe_id = ${id} order by i.code`,
      );
      expect(rows).toEqual([
        { code: "CHICKEN-BREAST", qty: "120.0000", entered_qty: "0.1200", entered_unit: "kg", version: 1 },
        { code: "COCONUT-MILK", qty: "250.0000", entered_qty: "0.2500", entered_unit: "กล่อง 1 ลิตร", version: 1 },
        { code: "EGG", qty: "1.0000", entered_qty: "1.0000", entered_unit: "pc", version: 1 },
        { code: "FISH-SAUCE", qty: "15.0000", entered_qty: "15.0000", entered_unit: "ml", version: 1 },
      ]);

      // Invalid ingredient lists are rejected as a whole.
      const bad = async (list: { item: string; qty: number; unit?: string }[], code: RegExp) =>
        expect(
          s.as("U-ADMIN", (sql) => sql`select public.update_recipe_version(
            (select id from recipe_versions where recipe_id = ${id}), ${FUTURE}::timestamptz, ${ingredients(sql, list)}, null)`),
          JSON.stringify(list),
        ).rejects.toThrow(code);
      await bad([{ item: "CHICKEN-BREAST", qty: 1, unit: "แผง" }], /^unknown_unit$/);
      await bad([], /^empty_recipe$/);
      await bad([{ item: "NOPE", qty: 1 }], /^not_found$/);
      await bad([{ item: "EGG", qty: 0 }], /^invalid_input$/);
      await bad([{ item: "EGG", qty: 1 }, { item: "EGG", qty: 2 }], /^duplicate_ingredient$/);
      const [{ n }] = await s.admin(
        (sql) => sql`select count(*)::int as n from recipe_ingredients g join recipe_versions v on v.id = g.recipe_version_id where v.recipe_id = ${id}`,
      );
      expect(n).toBe(4);

      await expect(s.as("U-ADMIN", (sql) => sql`select public.create_recipe('r-test-curry', 'ซ้ำ')`)).rejects.toThrow(
        /^duplicate_code$/,
      );
      for (const reason of [null, " "]) {
        await expect(
          s.as("U-ADMIN", (sql) => sql`select public.update_recipe(${id}::uuid, 'แกงเขียวหวานทดสอบ', ${reason})`),
        ).rejects.toThrow(/^reason_required$/);
      }
      await s.as("U-ADMIN", (sql) => sql`select public.update_recipe(${id}::uuid, 'แกงเขียวหวานทดสอบ', 'เปลี่ยนชื่อ')`);
      const [r] = await s.admin((sql) => sql`select code, name_th from recipes where id = ${id}`);
      expect(r).toEqual({ code: "R-TEST-CURRY", name_th: "แกงเขียวหวานทดสอบ" });
    });
  });

  it("06: a new version needs a start date after now and after the latest version, and a reason", async () => {
    await scenario(async (s) => {
      const kaprao = await s.idOf("recipes", "R-KAPRAO");
      const list = [{ item: "PORK-MINCED", qty: 170 }, { item: "HOLY-BASIL", qty: 15 }];
      const create = (at: string | null, reason: string | null) =>
        s.as(
          "U-ADMIN",
          (sql) => sql`select public.create_recipe_version(${kaprao}::uuid, ${at}::timestamptz, ${ingredients(sql, list)}, ${reason}) as id`,
        );
      await expect(create("2026-09-24T02:59:00Z", "ย้อนหลัง")).rejects.toThrow(/^effective_from_in_past$/);
      await expect(create(FUTURE, null)).rejects.toThrow(/^change_reason_required$/);
      await expect(create(FUTURE, "  ")).rejects.toThrow(/^change_reason_required$/);
      const [{ id: v3 }] = await create(LATER, "หมูเพิ่ม");
      await expect(create(FUTURE, "ก่อน v3")).rejects.toThrow(/^effective_from_out_of_order$/);

      const [row] = await s.admin(
        (sql) => sql`select version, change_reason, created_by from recipe_versions where id = ${v3}`,
      );
      expect(row).toMatchObject({ version: 3, change_reason: "หมูเพิ่ม" });

      // Sales keep using v2 until v3 starts, then v3.
      expect((await s.as("U-WH", (sql) => explode(sql, "M001", [], 1, FUTURE)))[0].version).toBe(2);
      const v3rows = asMap(await s.as("U-WH", (sql) => explode(sql, "M001", [], 1, LATER)));
      expect(v3rows).toEqual({ "PORK-MINCED": 170, "HOLY-BASIL": 15 });
    });
  });

  it("06: a version that has started cannot be changed; a pending one can", async () => {
    await scenario(async (s) => {
      const kaprao = await s.idOf("recipes", "R-KAPRAO");
      const [v2] = await s.admin(
        (sql) => sql`select id from recipe_versions where recipe_id = ${kaprao} and version = 2`,
      );
      const list = [{ item: "PORK-MINCED", qty: 999 }];
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.update_recipe_version(${v2.id}::uuid, ${FUTURE}::timestamptz, ${ingredients(sql, list)}, 'แก้')`),
      ).rejects.toThrow(/^recipe_version_locked$/);
      // Not even the database owner's direct writes slip through for a started version.
      await expect(
        s.admin((sql) => sql`update recipe_ingredients set qty = 1 where recipe_version_id = ${v2.id}`),
      ).rejects.toThrow(/recipe_version_locked/);
      await expect(
        s.admin((sql) => sql`delete from recipe_versions where id = ${v2.id}`),
      ).rejects.toThrow(/recipe_version_locked/);

      const [{ id: v3 }] = await s.as(
        "U-ADMIN",
        (sql) => sql`select public.create_recipe_version(${kaprao}::uuid, ${LATER}::timestamptz, ${ingredients(sql, list)}, 'ทดลอง') as id`,
      );
      await s.as(
        "U-ADMIN",
        (sql) => sql`select public.update_recipe_version(${v3}::uuid, ${FUTURE}::timestamptz,
                       ${ingredients(sql, [{ item: "PORK-MINCED", qty: 0.18, unit: "kg" }])}, 'แก้ก่อนเริ่มใช้')`,
      );
      const [saved] = await s.admin(
        (sql) => sql`select v.effective_from, v.change_reason, array_agg(g.qty::text) as qty
                       from recipe_versions v join recipe_ingredients g on g.recipe_version_id = v.id
                      where v.id = ${v3} group by v.id`,
      );
      expect(saved.effective_from.toISOString()).toBe(FUTURE);
      expect(saved).toMatchObject({ change_reason: "แก้ก่อนเริ่มใช้", qty: ["180.0000"] });
      // Moving it before v2 or into the past is rejected.
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.update_recipe_version(${v3}::uuid, '2026-09-23T18:00:00Z'::timestamptz, ${ingredients(sql, list)}, 'x')`),
      ).rejects.toThrow(/^effective_from_in_past$/);

      // Once the clock passes its start, it is locked too.
      await s.setNow(LATER);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.update_recipe_version(${v3}::uuid, ${LATER}::timestamptz, ${ingredients(sql, list)}, 'x')`),
      ).rejects.toThrow(/^recipe_version_locked$/);
    });
  });

  it("06: admin adds, edits and deletes an option with add/remove/replace adjustments", async () => {
    await scenario(async (s) => {
      const tomyum = await s.idOf("recipes", "R-TOMYUM");
      const save = (adjustments: unknown, name = "ทะเลรวม", reason: string | null = "ปรับตัวเลือก") =>
        s.as(
          "U-ADMIN",
          (sql) => sql`select public.save_recipe_option(${tomyum}::uuid, 'OPT-SEAFOOD', ${name}, 30, ${sql.json(adjustments as never)}, ${reason}) as id`,
        );
      // A new option needs no reason.
      const [{ id }] = await save(
        [
          { type: "replace", from: "SHRIMP", to: "SQUID" },
          { type: "add", item: "SHRIMP", qty: 0.05, unit: "kg" },
          { type: "remove", item: "COCONUT-MILK" },
        ],
        "ทะเลรวม",
        null,
      );
      const at = mock.scenarios.now;
      const plain = asMap(await s.as("U-WH", (sql) => explode(sql, "M003", [], 1, at)));
      const seafood = asMap(await s.as("U-WH", (sql) => explode(sql, "M003", ["OPT-SEAFOOD"], 1, at)));
      const { SHRIMP: shrimp, ...rest } = plain;
      delete rest["COCONUT-MILK"];
      expect(seafood).toEqual({ ...rest, SQUID: shrimp, SHRIMP: 50 });

      await expect(save([{ type: "add", item: "SHRIMP", qty: 1, unit: "แผง" }])).rejects.toThrow(/^unknown_unit$/);
      await expect(save([{ type: "add", item: "SHRIMP" }])).rejects.toThrow(/^invalid_adjustment$/);
      await expect(save([{ type: "replace", from: "SHRIMP" }])).rejects.toThrow(/^invalid_adjustment$/);
      await expect(save([{ type: "replace", from: "SHRIMP", to: "SHRIMP" }])).rejects.toThrow(/^invalid_adjustment$/);
      await expect(save([{ type: "double", item: "SHRIMP" }])).rejects.toThrow(/^invalid_adjustment$/);
      await expect(save([])).rejects.toThrow(/^invalid_adjustment$/);

      // Options are not versioned, so editing one needs a reason (spec §3).
      for (const reason of [null, " "]) {
        await expect(save([{ type: "add", item: "SQUID", qty: 40 }], "เพิ่มหมึก", reason)).rejects.toThrow(
          /^reason_required$/,
        );
      }
      const [{ id: same }] = await save([{ type: "add", item: "SQUID", qty: 40 }], "เพิ่มหมึก", "ลูกค้าขอหมึกเพิ่ม");
      expect(same).toBe(id);
      expect(asMap(await s.as("U-WH", (sql) => explode(sql, "M003", ["OPT-SEAFOOD"], 1, at)))).toEqual({
        ...plain,
        SQUID: 40,
      });

      await expect(s.as("U-ADMIN", (sql) => sql`select public.delete_recipe_option(${id}::uuid)`)).rejects.toThrow(
        /^reason_required$/,
      );
      await s.as("U-ADMIN", (sql) => sql`select public.delete_recipe_option(${id}::uuid, 'เลิกขายตัวเลือกนี้')`);
      await expect(s.as("U-WH", (sql) => explode(sql, "M003", ["OPT-SEAFOOD"], 1, at))).rejects.toThrow(/^no_recipe$/);

      const log = await s.admin(
        (sql) => sql`select action, reason from audit_log where entity = 'recipe' and entity_id = 'R-TOMYUM' order by id`,
      );
      expect(log).toEqual([
        { action: "save_option", reason: null },
        { action: "save_option", reason: "ลูกค้าขอหมึกเพิ่ม" },
        { action: "delete_option", reason: "เลิกขายตัวเลือกนี้" },
      ]);
    });
  });

  it("06: only admin can change recipes, and every change is audited with actor and reason", async () => {
    await scenario(async (s) => {
      const kaprao = await s.idOf("recipes", "R-KAPRAO");
      const list = [{ item: "PORK-MINCED", qty: 170 }];
      for (const user of ["U-PURCH", "U-WH", "U-MGR-SIAM", "U-STAFF-SIAM", "U-EXEC", "U-APPROVER"]) {
        await expect(s.as(user, (sql) => sql`select public.create_recipe('R-X', 'x')`), user).rejects.toThrow(
          /^forbidden$/,
        );
        await expect(
          s.as(user, (sql) => sql`select public.create_recipe_version(${kaprao}::uuid, ${LATER}::timestamptz, ${ingredients(sql, list)}, 'x')`),
          user,
        ).rejects.toThrow(/^forbidden$/);
        await expect(
          s.as(user, (sql) => sql`select public.save_recipe_option(${kaprao}::uuid, 'OPT-X', 'x', 0, ${sql.json([{ type: "remove", item: "GARLIC" }])})`),
          user,
        ).rejects.toThrow(/^forbidden$/);
        await expect(
          s.as(user, (sql) => sql`update recipe_ingredients set qty = 1`),
          user,
        ).rejects.toThrow(/permission denied/);
        await expect(
          s.as(user, (sql) => sql`update pos_menus set recipe_id = null`),
          user,
        ).rejects.toThrow(/permission denied/);
      }
      await expect(s.as("U-ADMIN", (sql) => sql`delete from recipe_options`)).rejects.toThrow(/permission denied/);

      const id = await createRecipe(s);
      await s.as("U-ADMIN", async (sql) => {
        await sql`select public.create_recipe_version(${id}::uuid, ${FUTURE}::timestamptz, ${ingredients(sql, list)}, null)`;
        await sql`select public.create_recipe_version(${kaprao}::uuid, ${LATER}::timestamptz, ${ingredients(sql, list)}, 'หมูเพิ่ม')`;
      });
      const log = await s.admin(
        (sql) => sql`select a.entity_id, a.action, a.reason, u.code as actor, a.after->>'version' as version
                       from audit_log a join app_users u on u.id = a.actor_id where a.entity = 'recipe' order by a.id`,
      );
      expect(log).toEqual([
        { entity_id: "R-TEST-CURRY", action: "create", reason: null, actor: "U-ADMIN", version: null },
        { entity_id: "R-TEST-CURRY", action: "create_version", reason: null, actor: "U-ADMIN", version: "1" },
        { entity_id: "R-KAPRAO", action: "create_version", reason: "หมูเพิ่ม", actor: "U-ADMIN", version: "3" },
      ]);
    });
  });
});
