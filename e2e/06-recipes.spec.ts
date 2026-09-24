import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock, posEvent, scenario } from "../mock-data";
import { signInAs } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

/** ISO UTC → "YYYY-MM-DDTHH:mm" in Bangkok (UTC+7, no DST), as a datetime-local input takes it. */
const bangkokLocal = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16);
const itemName = (code: string) => mock.master.items.find((i) => i.code === code)!.name_th;
const baseLabel = (code: string) =>
  ({ g: "ก.", ml: "มล.", pc: "ชิ้น" })[mock.master.items.find((i) => i.code === code)!.base_unit];
const qtyText = (code: string, qty: number) => `${qty.toLocaleString("th-TH", { maximumFractionDigits: 4 })} ${baseLabel(code)}`;

// Recipes and menus created here are removed afterwards; their versions start in the future,
// so they are still pending and deletable. Each project cleans only its own codes.
const recipePrefix = (project: string) => `E2E-R-${project.toUpperCase()}-`;
const menuPrefix = (project: string) => `E2E-M-${project.toUpperCase()}-`;
test.afterAll(async ({}, testInfo) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const recipes = sql`select id from public.recipes where code like ${recipePrefix(testInfo.project.name) + "%"}`;
  await sql`delete from public.pos_menus where pos_menu_code like ${menuPrefix(testInfo.project.name) + "%"}`;
  await sql`delete from public.recipe_options where recipe_id in (${recipes})`;
  await sql`delete from public.recipe_versions where recipe_id in (${recipes})`;
  await sql`delete from public.recipes where code like ${recipePrefix(testInfo.project.name) + "%"}`;
  await sql.end();
});

/** The latest audit row for an entity, to check the reason a UI change recorded. */
async function lastAudit(entity: string, entityId: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [row] = await sql`select action, reason from public.audit_log
                             where entity = ${entity} and entity_id = ${entityId} order by id desc limit 1`;
    return { ...row };
  } finally {
    await sql.end();
  }
}

async function calculate(page: Page, menu: string, options: string[], at: string, qty = 1) {
  const form = page.getByRole("form", { name: "คำนวณวัตถุดิบ" });
  // The option checkboxes follow the chosen menu once the form has hydrated; retry until they do.
  await expect(async () => {
    await form.getByLabel("เมนู POS").selectOption(menu);
    for (const o of options) {
      await expect(form.getByRole("checkbox", { name: new RegExp(`\\(${o}\\)`) })).toBeVisible({ timeout: 1000 });
    }
  }).toPass();
  await form.getByLabel("จำนวนจาน").fill(String(qty));
  await form.getByLabel("เวลาขาย (เวลาไทย)").fill(bangkokLocal(at));
  for (const box of await form.getByRole("checkbox").all()) await box.uncheck();
  for (const o of options) await form.getByRole("checkbox", { name: new RegExp(`\\(${o}\\)`) }).check();
  await form.getByRole("button", { name: "คำนวณ" }).click();
  await expect(page).toHaveURL(new RegExp(`menu=${menu}`));
}

async function expectExploded(page: Page, items: Record<string, number>) {
  const result = page.getByTestId("explode-result");
  await expect(result.locator("tbody tr")).toHaveCount(Object.keys(items).length);
  for (const [code, qty] of Object.entries(items)) {
    await expect(result.getByTestId(`explode-${code}`)).toContainText(itemName(code));
    await expect(result.getByTestId(`explode-${code}`)).toContainText(qtyText(code, qty));
  }
}

test("06: recipe list shows the version in use and the POS menus without a recipe", async ({ page }) => {
  await signInAs(page, "U-ADMIN");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "สูตรอาหาร" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "สูตรอาหาร" })).toBeVisible();

  for (const r of mock.recipes.recipes) await expect(page.getByTestId(`recipe-${r.code}`)).toContainText(r.name_th);
  const kaprao = page.getByTestId("recipe-R-KAPRAO");
  await expect(kaprao).toContainText("เวอร์ชัน 2");
  await expect(kaprao).toContainText("ตั้งแต่ 24 ก.ย. 2569 00:00");
  await expect(kaprao).toContainText("เปลี่ยนเป็นไก่, ไข่ดาว, พิเศษ");
  await expect(kaprao).toContainText("M001");

  const unmapped = mock.recipes.menus.filter((m) => !m.recipe);
  await expect(page.getByTestId("unmapped-count")).toHaveText(`เมนู POS ที่ยังไม่มีสูตร ${unmapped.length} รายการ`);
  await expect(page.getByRole("status")).toContainText("M999 เมนูพิเศษประจำวัน");
  await noSideScroll(page);
  await shot(page, "06-recipes-list");

  await kaprao.getByRole("link", { name: "ผัดกะเพราหมูสับราดข้าว" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ผัดกะเพราหมูสับราดข้าว" })).toBeVisible();
  const [v1, v2] = mock.recipes.recipes.find((r) => r.code === "R-KAPRAO")!.versions;
  const card1 = page.getByTestId("version-1");
  const card2 = page.getByTestId("version-2");
  await expect(card2).toContainText("ใช้อยู่");
  await expect(card2).toContainText("เริ่มใช้ 24 ก.ย. 2569 00:00");
  await expect(card2).toContainText(v2.change_reason!);
  await expect(card1).toContainText("เลิกใช้แล้ว");
  for (const [card, v] of [[card1, v1], [card2, v2]] as const) {
    for (const g of v.ingredients) {
      await expect(card.getByRole("row", { name: new RegExp(itemName(g.item).replace(/[()]/g, ".")) })).toContainText(
        qtyText(g.item, g.qty),
      );
    }
    await expect(card).toContainText("เริ่มใช้แล้ว แก้ไขไม่ได้");
  }
  await expect(page.getByTestId("option-OPT-EGG")).toContainText("เพิ่ม ไข่ไก่ 1 ชิ้น");
  await expect(page.getByTestId("option-OPT-EGG")).toContainText("เพิ่ม น้ำมันพืช 20 มล.");
  await expect(page.getByTestId("option-OPT-CHICKEN")).toContainText("เปลี่ยน หมูสับ เป็น อกไก่ (ปริมาณเท่าเดิม)");
  await expect(page.getByTestId("recipe-menus")).toContainText("M001 ผัดกะเพราหมูสับราดข้าว");
  await noSideScroll(page);
  await shot(page, "06-recipe-detail");
});

test("S10: the calculator uses v1 for a sale before 24 ก.ย. 00:00 and v2 after", async ({ page }) => {
  const [before, after] = scenario("S10").steps;
  await signInAs(page, "U-ADMIN");
  await page.goto("/recipes/menus");
  for (const step of [before, after]) {
    const e = posEvent(step.input!.event as string);
    const line = e.lines[0];
    await calculate(page, line.menu_code, line.options, e.occurred_at, line.qty);
    const version = (step.expect!.recipe_version as Record<string, number>)["R-KAPRAO"];
    await expect(page.getByTestId("explode-result")).toContainText(`R-KAPRAO เวอร์ชัน ${version}`);
    await expectExploded(page, (step.expect!.deducted as { items: Record<string, number> }).items);
  }
  await noSideScroll(page);
  await shot(page, "06-menus-calculator");
});

test("S11: options ไข่ดาว + เปลี่ยนเป็นไก่ and ไม่ใส่ถั่ว; M999 has no recipe", async ({ page }) => {
  const step = scenario("S11").steps[0];
  const e = posEvent(step.input!.event as string);
  await signInAs(page, "U-MGR-SIAM");
  await page.goto("/recipes/menus");

  // Sum of both lines equals the scenario's expected deduction.
  const total: Record<string, number> = {};
  for (const line of e.lines) {
    await calculate(page, line.menu_code, line.options, e.occurred_at, line.qty);
    const rows = page.getByTestId("explode-result").locator("tbody tr");
    await expect(rows.first()).toBeVisible();
    for (const row of await rows.all()) {
      const code = (await row.getAttribute("data-testid"))!.replace("explode-", "");
      const qty = Number((await row.locator("td").nth(1).innerText()).replace(/[^\d.]/g, ""));
      total[code] = Math.round(((total[code] ?? 0) + qty) * 10000) / 10000;
    }
  }
  expect(total).toEqual((step.expect!.deducted as { items: Record<string, number> }).items);
  for (const item of step.expect!.not_deducted as string[]) expect(total).not.toHaveProperty(item);

  const m999 = posEvent("E-1004");
  await calculate(page, "M999", [], m999.occurred_at);
  await expect(page.getByTestId("explode-result").getByRole("alert")).toHaveText(
    "เมนูหรือตัวเลือกนี้ยังไม่มีสูตรที่มีผล ณ เวลาขาย",
  );
  await noSideScroll(page);
});

test("06: admin creates a recipe with versions in usage units, an option, and maps a POS menu to it", async ({
  page,
}) => {
  const project = test.info().project.name;
  const stamp = Date.now();
  const code = `${recipePrefix(project)}${stamp}`;
  const menuCode = `${menuPrefix(project)}${stamp}`;
  const name = `ข้าวไก่ทดสอบ ${project} ${stamp}`;

  await signInAs(page, "U-ADMIN");
  await page.goto("/recipes");
  await page.getByRole("link", { name: "เพิ่มสูตร" }).click();
  const create = page.getByRole("form", { name: "เพิ่มสูตร" });
  await create.getByLabel("รหัสสูตร").fill(code);
  await create.getByLabel("ชื่อสูตร").fill(name);
  await create.getByRole("button", { name: "เพิ่มสูตร" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("เพิ่มสูตรแล้ว")).toBeVisible();
  const recipeUrl = page.url();

  // Version 1 entered in usage units; the preview shows base units before saving.
  const form = page.getByRole("form", { name: "สร้างเวอร์ชันใหม่" });
  await expect(form.getByLabel("เหตุผลการเปลี่ยนสูตร (ถ้ามี)")).toBeVisible();
  await form.getByLabel("วัตถุดิบ แถวที่ 1").selectOption("CHICKEN-BREAST");
  await form.getByLabel("หน่วย แถวที่ 1").selectOption("kg");
  await form.getByLabel("ปริมาณ แถวที่ 1").fill("0.12");
  await expect(form.getByTestId("ingredient-row-1").getByTestId("base-preview")).toHaveText("= 120 ก.");
  await form.getByRole("button", { name: "เพิ่มส่วนผสม" }).click();
  await form.getByLabel("วัตถุดิบ แถวที่ 2").selectOption("JASMINE-RICE");
  await form.getByLabel("ปริมาณ แถวที่ 2").fill("90");
  await shot(page, "06-recipe-new-version");
  await form.getByRole("button", { name: "สร้างเวอร์ชันใหม่" }).click();

  const v1 = page.getByTestId("version-1");
  await expect(v1).toContainText("รอเริ่มใช้");
  await expect(v1).toContainText("0.12 kg (120 ก.)");
  await expect(v1).toContainText("90 ก.");

  // A pending version can still be edited.
  await v1.getByText("แก้ไขเวอร์ชันนี้ (ยังไม่เริ่มใช้)").click();
  const edit = page.getByRole("form", { name: "บันทึกเวอร์ชัน 1" });
  await edit.getByLabel("ปริมาณ แถวที่ 1").fill("0.15");
  await edit.getByRole("button", { name: "บันทึกเวอร์ชัน 1" }).click();
  await expect(edit.getByRole("status")).toHaveText("บันทึกเวอร์ชันที่รอเริ่มใช้แล้ว");
  await expect(v1).toContainText("0.15 kg (150 ก.)");

  // Version 2 needs a reason and starts after version 1.
  const next = page.getByRole("form", { name: "สร้างเวอร์ชันใหม่" });
  await expect(next.getByLabel("ปริมาณ แถวที่ 1")).toHaveValue("0.15");
  await next.getByLabel("ปริมาณ แถวที่ 2").fill("100");
  await next.getByLabel("เหตุผลการเปลี่ยนสูตร").fill("ข้าวเพิ่มตามมาตรฐานใหม่");
  await next.getByRole("button", { name: "สร้างเวอร์ชันใหม่" }).click();
  const v2 = page.getByTestId("version-2");
  await expect(v2).toContainText("100 ก.");
  await expect(v2).toContainText("ข้าวเพิ่มตามมาตรฐานใหม่");

  // Moving version 2 before version 1 is rejected.
  await v2.getByText("แก้ไขเวอร์ชันนี้ (ยังไม่เริ่มใช้)").click();
  const edit2 = page.getByRole("form", { name: "บันทึกเวอร์ชัน 2" });
  const v1Local = await page
    .getByRole("form", { name: "บันทึกเวอร์ชัน 1" })
    .getByLabel("วันเวลาเริ่มใช้ (เวลาไทย)")
    .inputValue();
  await edit2.getByLabel("วันเวลาเริ่มใช้ (เวลาไทย)").fill(v1Local);
  await edit2.getByRole("button", { name: "บันทึกเวอร์ชัน 2" }).click();
  await expect(edit2.getByRole("alert")).toHaveText("วันเริ่มใช้ต้องอยู่หลังเวอร์ชันก่อนหน้า และก่อนเวอร์ชันถัดไป");

  // An option that swaps chicken for pork.
  const option = page.getByRole("form", { name: "เพิ่มตัวเลือก" });
  await option.getByLabel("รหัสตัวเลือก POS").fill("OPT-PORK");
  await option.getByLabel("ชื่อตัวเลือก").fill("เปลี่ยนเป็นหมู");
  await option.getByLabel("การปรับ แถวที่ 1").selectOption("replace");
  await option.getByLabel("วัตถุดิบที่ปรับ แถวที่ 1").selectOption("CHICKEN-BREAST");
  await option.getByLabel("เปลี่ยนเป็น แถวที่ 1").selectOption("PORK-MINCED");
  await option.getByRole("button", { name: "เพิ่มตัวเลือก" }).click();
  await expect(page.getByTestId("option-OPT-PORK")).toContainText("เปลี่ยน อกไก่ เป็น หมูสับ (ปริมาณเท่าเดิม)");

  // Options are not versioned, so editing one needs a reason, kept in the audit (spec §3).
  const pork = page.getByTestId("option-OPT-PORK");
  await pork.getByText("แก้ไขตัวเลือก OPT-PORK", { exact: true }).click();
  const editOption = page.getByRole("form", { name: "แก้ไขตัวเลือก OPT-PORK" });
  await editOption.getByLabel("ชื่อตัวเลือก").fill("เปลี่ยนเป็นหมูสับ");
  await editOption.getByLabel("เหตุผลการแก้ไข").fill("ชื่อให้ตรงกับ POS");
  await editOption.getByRole("button", { name: "บันทึกตัวเลือก" }).click();
  await expect(pork.getByRole("heading", { name: "เปลี่ยนเป็นหมูสับ" })).toBeVisible();
  expect(await lastAudit("recipe", code)).toEqual({ action: "save_option", reason: "ชื่อให้ตรงกับ POS" });
  await noSideScroll(page);
  await shot(page, "06-recipe-detail-admin");

  // A new POS menu starts unmapped, then is mapped from the unmapped list.
  await page.goto("/recipes/menus");
  const add = page.getByRole("form", { name: "เพิ่มเมนู POS" });
  await add.getByLabel("รหัสเมนู POS").fill(menuCode);
  await add.getByLabel("ชื่อเมนู").fill("ข้าวไก่ทดสอบ");
  await add.getByLabel("ราคาขาย (บาท)").fill("65");
  await add.getByRole("button", { name: "เพิ่มเมนู POS" }).click();
  const pending = page.getByTestId(`unmapped-${menuCode}`);
  await expect(pending).toContainText("ยังไม่มีสูตร");
  await expect(page.getByTestId("unmapped-M999")).toBeVisible();
  await shot(page, "06-menus-unmapped");
  await pending.getByLabel(`สูตรของ ${menuCode}`).selectOption({ label: `${name} (${code})` });
  await pending.getByRole("button", { name: "บันทึก" }).click();
  await expect(page.getByTestId(`unmapped-${menuCode}`)).toHaveCount(0);
  await expect(page.getByTestId(`menu-${menuCode}`)).toContainText(name);
  await expect(page.getByTestId(`menu-${menuCode}`)).toContainText("฿65.00");
  await noSideScroll(page);

  // Version 1 has not started, so a sale now has no recipe yet.
  await calculate(page, menuCode, ["OPT-PORK"], new Date().toISOString());
  await expect(page.getByTestId("explode-result").getByRole("alert")).toBeVisible();

  // Removing an existing mapping needs a reason; the menu goes back on the unmapped list.
  const row = page.getByTestId(`menu-${menuCode}`);
  await row.getByText("เปลี่ยนสูตร", { exact: true }).click();
  const remap = row.getByRole("form", { name: `จับคู่สูตร ${menuCode}` });
  await remap.getByLabel(`สูตรของ ${menuCode}`).selectOption("");
  await remap.getByLabel(`เหตุผลการเปลี่ยนสูตร ${menuCode}`).fill("ยังไม่เปิดขาย");
  await remap.getByRole("button", { name: "บันทึก" }).click();
  await expect(page.getByTestId(`unmapped-${menuCode}`)).toBeVisible();
  expect(await lastAudit("pos_menu", menuCode)).toEqual({ action: "map", reason: "ยังไม่เปิดขาย" });

  // Deleting an option needs a reason too.
  await page.goto(recipeUrl);
  const del = page.getByRole("form", { name: "ลบตัวเลือก OPT-PORK" });
  await del.getByLabel("เหตุผลที่ลบ OPT-PORK").fill("เลิกขายตัวเลือกนี้");
  await del.getByRole("button", { name: "ลบตัวเลือก OPT-PORK" }).click();
  await expect(page.getByTestId("option-OPT-PORK")).toHaveCount(0);
  expect(await lastAudit("recipe", code)).toEqual({ action: "delete_option", reason: "เลิกขายตัวเลือกนี้" });
});

test("06: non-admin reads recipes and menus but cannot change them", async ({ page }) => {
  await signInAs(page, "U-STAFF-SIAM");
  await page.goto("/recipes");
  await expect(page.getByTestId("recipe-R-PADTHAI")).toContainText("ผัดไทยกุ้งสด");
  await expect(page.getByRole("link", { name: "เพิ่มสูตร" })).toHaveCount(0);

  await page.getByTestId("recipe-R-PADTHAI").getByRole("link", { name: "ผัดไทยกุ้งสด" }).click();
  await expect(page.getByTestId("version-1")).toContainText("ใช้อยู่");
  await expect(page.getByTestId("option-OPT-NO-PEANUT")).toContainText("ไม่ใส่ ถั่วลิสงคั่ว");
  await expect(page.getByRole("form")).toHaveCount(0);
  await expect(page.getByText("เริ่มใช้แล้ว แก้ไขไม่ได้")).toHaveCount(0);

  await page.goto("/recipes/menus");
  await expect(page.getByTestId("unmapped-M999")).toContainText("ให้ผู้ดูแลระบบจับคู่สูตร");
  await expect(page.getByRole("form", { name: /จับคู่สูตร|เพิ่มเมนู POS/ })).toHaveCount(0);
  await noSideScroll(page);
  await shot(page, "06-menus-readonly");

  const response = await page.goto("/recipes/new");
  expect(response?.status()).toBe(404);
});
