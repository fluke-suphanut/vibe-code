import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock, scenario } from "../mock-data";
import { signInAs } from "./helpers";

// First-visit dev compiles can exceed the 5 s default while other workspaces load the machine.
const expect = baseExpect.configure({ timeout: 15_000 });

const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

const s06 = scenario("S06").steps[0];
const s06Input = s06.input as { lot: string; qty: number; waste_type: string; reason: string };
const s06Expect = s06.expect as { waste_value_thb: number };
const sprout = mock.opening.lots.find((l) => l.lot_code === s06Input.lot)!;
const thb = (n: number) => `฿${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Recording waste writes to the seeded ledger. Each project tags its reasons and wastes a share
// of ARI-SPROUT-A small enough that both projects can run at once (desktop the S06 2 kg, tablet
// 400 g). afterAll then removes this project's records and restores the baseline: as the table
// owner it lifts the ledger's immutability trigger for that one transaction, which only a local
// test teardown may ever do.
const tag = () => `E2E-${test.info().project.name.toUpperCase()}`;
const share = () => (test.info().project.name === "desktop" ? { kg: "2", g: s06Input.qty } : { kg: "0.4", g: 400 });

test.afterAll(async ({}, testInfo) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const t = `%E2E-${testInfo.project.name.toUpperCase()}%`;
  try {
    await sql.begin(async (tx) => {
      const rows = await tx`select id, lot_id, movement_id from public.waste_records where reason like ${t}`;
      if (!rows.length) return;
      await tx`alter table public.stock_movements disable trigger stock_movements_no_update`;
      await tx`delete from public.waste_records where id in ${tx(rows.map((r) => r.id))}`;
      await tx`delete from public.stock_movements where id in ${tx(rows.map((r) => r.movement_id))}`;
      await tx`alter table public.stock_movements enable trigger stock_movements_no_update`;
      await tx`update public.lots l set qty_on_hand = (select coalesce(sum(m.qty), 0) from public.stock_movements m where m.lot_id = l.id)
                where l.id in ${tx([...new Set(rows.map((r) => r.lot_id))])}`;
      await tx`delete from public.command_log where command = 'record_waste' and request ->> 'reason' like ${t}`;
    });
  } finally {
    await sql.end();
  }
});

async function lotId(code: string): Promise<string> {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [row] = await sql`select id from public.lots where code = ${code}`;
    return row.id as string;
  } finally {
    await sql.end();
  }
}

async function as(browser: Browser, user: string) {
  const context = await browser.newContext({ viewport: test.info().project.use.viewport ?? undefined });
  const page = await context.newPage();
  await signInAs(page, user);
  return page;
}

const lotSelect = (page: Page) => page.getByRole("combobox", { name: /^ล็อต/ });

test("S06: branch manager records 2 kg of ARI-SPROUT-A; the lot drops and the list shows type, reason and value", async ({
  page,
}) => {
  const { kg, g } = share();
  const reason = `${s06Input.reason} ${tag()}`;
  await signInAs(page, s06.actor);
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ของเสีย" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ของเสีย" })).toBeVisible();
  await page.getByRole("link", { name: "บันทึกของเสีย" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "บันทึกของเสีย" })).toBeVisible();

  // Only this branch's lots are offered, each with its balance and unit.
  const options = lotSelect(page).locator("option");
  await expect(options.filter({ hasText: "ARI-" }).first()).toBeAttached();
  expect(await options.filter({ hasText: /^(CW|SIAM|TL)-/ }).count()).toBe(0);
  await expect(options.filter({ hasText: s06Input.lot })).toContainText("คงเหลือ");
  await expect(options.filter({ hasText: s06Input.lot })).toContainText("ก.");

  await lotSelect(page).selectOption(await lotId(s06Input.lot));
  const summary = page.getByTestId("waste-lot-summary");
  await expect(summary).toContainText("ถั่วงอก");
  await expect(summary).toContainText("หมดอายุ");
  await expect(summary).toContainText(`${sprout.unit_cost_thb} บาท ต่อ 1 ก.`);
  await expect(page.getByTestId("waste-lot-available")).toContainText(/\d ก\. · [\d.,]+ kg/);
  // An expired lot suggests the "expired" type.
  await expect(page.getByRole("combobox", { name: "ประเภทของเสีย" })).toHaveValue(s06Input.waste_type);

  await page.getByRole("textbox", { name: "จำนวนที่เสีย" }).fill(kg);
  await page.getByRole("combobox", { name: "หน่วย" }).selectOption("kg");
  const value = (g / s06Input.qty) * s06Expect.waste_value_thb;
  await expect(page.getByTestId("waste-preview")).toHaveText(`= ${g.toLocaleString("en-US")} ก. · มูลค่าประมาณ ${thb(value)}`);
  await page.getByRole("textbox", { name: /^เหตุผล/ }).fill(reason);
  await noSideScroll(page);
  await shot(page, "10-waste-form");
  await page.getByRole("button", { name: "บันทึกของเสีย" }).click();

  await expect(page).toHaveURL(/\/waste\?recorded=W-/);
  await expect(page.getByRole("status")).toContainText("บันทึกของเสีย W-");
  const code = new URL(page.url()).searchParams.get("recorded")!;
  const row = page.getByTestId(`waste-${code}`);
  await expect(row).toContainText("ถั่วงอก");
  await expect(row).toContainText(s06Input.lot);
  await expect(row).toContainText("หมดอายุ");
  await expect(row).toContainText(reason);
  await expect(row.getByTestId("waste-qty")).toContainText(`${g.toLocaleString("en-US")} ก.`);
  await expect(row.getByTestId("waste-qty")).toContainText(`(${kg} kg)`);
  await expect(row.getByTestId("waste-value")).toHaveText(thb(value));
  await expect(row).toContainText(mock.master.users.find((u) => u.code === s06.actor)!.name_th);
  await expect(page.getByTestId("waste-type-expired")).toBeVisible();
  await noSideScroll(page);
  await shot(page, "10-waste-list");

  // The lot page shows the waste movement out of that lot.
  await row.getByRole("link", { name: s06Input.lot }).click();
  await expect(page.getByRole("heading", { level: 1, name: `ล็อต ${s06Input.lot}` })).toBeVisible();
  const history = page.getByRole("table", { name: "ประวัติการเคลื่อนไหว" });
  await expect(history.locator("tbody tr").filter({ hasText: code })).toContainText(`−${g.toLocaleString("en-US")} ก.`);
});

test("10: waste above the lot's balance is refused on screen and nothing is recorded", async ({ page }) => {
  await signInAs(page, s06.actor);
  await page.goto("/waste/new");
  await lotSelect(page).selectOption(await lotId(s06Input.lot));
  await page.getByRole("textbox", { name: "จำนวนที่เสีย" }).fill(String(sprout.qty + 1));
  await expect(page.getByTestId("waste-preview")).toContainText("เกินยอดคงเหลือของล็อต");
  await page.getByRole("textbox", { name: /^เหตุผล/ }).fill(`เกินยอด ${tag()}`);
  await page.getByRole("button", { name: "บันทึกของเสีย" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "บันทึกเกินยอดคงเหลือของล็อต" })).toContainText("บันทึกได้สูงสุด");
  await expect(page).toHaveURL(/\/waste\/new/);
  // The form keeps what was typed so it can be corrected.
  await expect(page.getByRole("textbox", { name: "จำนวนที่เสีย" })).toHaveValue(String(sprout.qty + 1));
  await shot(page, "10-waste-over");
});

test("S08: the executive sees waste across sites but cannot record it", async ({ browser }) => {
  const exec = await as(browser, "U-EXEC");
  await exec.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ของเสีย" }).click();
  await expect(exec.getByRole("heading", { level: 1, name: "ของเสีย" })).toBeVisible();
  await expect(exec.getByRole("link", { name: "บันทึกของเสีย" })).toHaveCount(0);
  const response = await exec.goto("/waste/new");
  expect(response?.status()).toBe(404);
  await exec.context().close();

  // Another branch's manager neither sees ARI waste nor gets ARI lots to choose from.
  const siam = await as(browser, "U-MGR-SIAM");
  await siam.goto("/waste?site=BR-ARI");
  await expect(siam.getByRole("combobox", { name: "site" }).locator("option")).toHaveText(["สาขาสยาม"]);
  await expect(siam.locator('[data-testid^="waste-W-"]').filter({ hasText: "ARI-" })).toHaveCount(0);
  await siam.goto("/waste/new");
  await expect(lotSelect(siam).locator("option").filter({ hasText: "SIAM-" }).first()).toBeAttached();
  expect(await lotSelect(siam).locator("option").filter({ hasText: "ARI-" }).count()).toBe(0);
  await siam.context().close();
});
