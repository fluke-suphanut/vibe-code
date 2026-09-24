import { expect as baseExpect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock } from "../mock-data";
import { signInAs } from "./helpers";

// The dev server compiles each route on its first visit, which can exceed the 5 s default while
// other workspaces load the machine.
const expect = baseExpect.configure({ timeout: 15_000 });

// Read-only screens over the seeded opening balance. The dev server runs on the real clock, so
// expiry statuses are computed here from today's Bangkok date with the same rule as the view.
const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const days = (date: string) => Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
const statusText = (expiresOn: string) => {
  const d = days(expiresOn);
  if (d < 0) return d === -1 ? "หมดอายุ (เมื่อวาน)" : `หมดอายุ (${-d} วันแล้ว)`;
  if (d <= mock.scenarios.near_expiry_days) return d === 0 ? "ใกล้หมดอายุ · หมดอายุวันนี้" : `ใกล้หมดอายุ · อีก ${d} วัน`;
  return "ปกติ";
};
const siteOf = new Map(mock.master.locations.map((l) => [l.code, l.site]));
const lotsAt = (site: string) => mock.opening.lots.filter((l) => siteOf.get(l.location) === site);
const lotRow = (page: Page, code: string) => page.getByTestId(`lot-${code}`);
const qty = (n: number, unit: string) => `${n.toLocaleString("en-US")} ${{ g: "ก.", ml: "มล.", pc: "ชิ้น" }[unit]}`;
const unitOf = (item: string) => mock.master.items.find((i) => i.code === item)!.base_unit;

async function lotId(code: string): Promise<string> {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [row] = await sql`select id from public.lots where code = ${code}`;
    return row.id as string;
  } finally {
    await sql.end();
  }
}

test("04: branch manager sees BR-SIAM lots with units, expiry and status, and no other site", async ({ page }) => {
  await signInAs(page, "U-MGR-SIAM");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "สต็อกและล็อต" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "สต็อกและล็อต" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "สาขาสยาม" })).toBeVisible();

  const siam = lotsAt("BR-SIAM");
  await expect(page.getByTestId("stock-count")).toContainText(`${siam.length} ล็อต`);
  for (const l of siam) {
    const row = lotRow(page, l.lot_code);
    await expect(row, l.lot_code).toContainText(qty(l.qty, unitOf(l.item)));
    await expect(row, l.lot_code).toContainText(statusText(l.expires_on));
  }
  for (const l of lotsAt("BR-ARI")) await expect(lotRow(page, l.lot_code)).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "site" }).locator("option")).toHaveText(["สาขาสยาม"]);

  // Item totals: pork at SIAM is SIAM-PORK-A + SIAM-PORK-B, listed in FEFO order.
  const pork = page.getByTestId("stock-PORK-MINCED");
  await expect(pork.getByTestId("item-on-hand")).toHaveText("3,000 ก.");
  await expect(pork.getByTestId("item-available")).toHaveText("3,000 ก.");
  await expect(pork.getByRole("link")).toHaveText(["SIAM-PORK-A", "SIAM-PORK-B"]);
  await noSideScroll(page);
  await shot(page, "04-stock-branch");
});

test("04: executive filters every site by site, category and status", async ({ page }) => {
  await signInAs(page, "U-EXEC");
  await page.goto("/stock?site=all");
  for (const s of mock.master.sites) await expect(page.getByRole("heading", { level: 2, name: s.name_th })).toBeVisible();
  await expect(page.getByTestId("stock-count")).toContainText(`${mock.opening.lots.length} ล็อต`);

  // CW basil: CW-BASIL-A has expired, so less can be picked than is on hand.
  const cwBasil = page.getByRole("table", { name: "สต็อก คลังกลาง บางนา" }).getByTestId("stock-HOLY-BASIL");
  await expect(cwBasil.getByTestId("item-on-hand")).toHaveText("5,500 ก.");
  const usable = lotsAt("CW")
    .filter((l) => l.item === "HOLY-BASIL" && days(l.expires_on) >= 0)
    .reduce((n, l) => n + l.qty, 0);
  if (usable < 5500) await expect(cwBasil.getByTestId("item-usable")).toHaveText(`ตัดได้ ${qty(usable, "g")}`);

  const form = page.getByRole("search", { name: "กรองสต็อก" });
  await form.getByRole("combobox", { name: "site" }).selectOption({ label: "สาขาอารีย์" });
  await form.getByRole("combobox", { name: "หมวด" }).selectOption("ผักและสมุนไพร");
  await form.getByRole("button", { name: "กรอง" }).click();
  await expect(page).toHaveURL(/site=BR-ARI/);
  const ariVeg = lotsAt("BR-ARI").filter(
    (l) => mock.master.items.find((i) => i.code === l.item)!.category === "ผักและสมุนไพร",
  );
  await expect(page.getByTestId("stock-count")).toContainText(`${ariVeg.length} ล็อต`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["สาขาอารีย์"]);
  for (const l of ariVeg) await expect(lotRow(page, l.lot_code)).toBeVisible();
  await expect(lotRow(page, "ARI-SPROUT-A")).toContainText(statusText("2026-09-23"));

  // Expired only, every site.
  await form.getByRole("combobox", { name: "site" }).selectOption("all");
  await form.getByRole("combobox", { name: "หมวด" }).selectOption("");
  await form.getByRole("combobox", { name: "สถานะ" }).selectOption("expired");
  await form.getByRole("button", { name: "กรอง" }).click();
  const expired = mock.opening.lots.filter((l) => days(l.expires_on) < 0);
  await expect(page.getByTestId("stock-count")).toContainText(`${expired.length} ล็อต`);
  for (const l of expired) await expect(lotRow(page, l.lot_code)).toContainText(statusText(l.expires_on));

  // Search by lot code.
  await page.goto("/stock?site=all&q=coconut-b");
  await expect(page.getByTestId("stock-count")).toHaveText("1 วัตถุดิบ · 1 ล็อต");
  await expect(lotRow(page, "CW-COCONUT-B")).toBeVisible();
  await noSideScroll(page);
  await shot(page, "04-stock-filtered");
});

test("04: lot page shows the §6 breakdown and the movement history", async ({ page }) => {
  const lot = mock.opening.lots.find((l) => l.lot_code === "SIAM-PORK-A")!;
  const admin = mock.master.users.find((u) => u.code === mock.opening.posted_by)!;
  await signInAs(page, "U-STAFF-SIAM");
  await page.goto("/stock");
  await page.getByRole("link", { name: "ประวัติล็อต SIAM-PORK-A" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "ล็อต SIAM-PORK-A" })).toBeVisible();
  await expect(page.getByText(statusText(lot.expires_on)).first()).toBeVisible();
  const breakdown = page.getByRole("table", { name: "ที่มาของยอดพร้อมใช้" });
  await expect(breakdown).toContainText(`รับเข้า (รวมยอดตั้งต้น)+${qty(lot.qty, "g")}`);
  await expect(breakdown).toContainText(`พร้อมใช้${qty(lot.qty, "g")}`);
  await expect(page.getByText("0.145 บาท ต่อ 1 ก.")).toBeVisible();

  const history = page.getByRole("table", { name: "ประวัติการเคลื่อนไหว" });
  const rows = history.locator("tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("20 ก.ย. 2569 07:00");
  await expect(rows.first()).toContainText("ยอดตั้งต้น");
  await expect(rows.first()).toContainText(`+${qty(lot.qty, "g")}`);
  await expect(rows.first()).toContainText(admin.name_th);
  await expect(rows.first()).toContainText("฿174.00");
  await noSideScroll(page);
  await shot(page, "04-stock-lot");
});

test("S08: a branch user cannot open another site's lot", async ({ page }) => {
  const ariLot = await lotId("ARI-PORK-A");
  await signInAs(page, "U-MGR-SIAM");
  const response = await page.goto(`/stock/lots/${ariLot}`);
  expect(response?.status()).toBe(404);
  // Asking for another site in the filter falls back to the user's own site.
  await page.goto("/stock?site=BR-ARI");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["สาขาสยาม"]);
  await expect(lotRow(page, "ARI-PORK-A")).toHaveCount(0);
});
