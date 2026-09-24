import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock } from "../mock-data";
import { signInAs } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const row = (page: Page, code: string) => page.getByTestId(`item-${code}`);

// Items created here are removed afterwards so reruns and other specs see the seeded baseline.
// Each project cleans only its own codes: desktop and tablet may run at the same time.
const E2E_CATEGORY = "ทดสอบ E2E";
const codePrefix = (project: string) => `E2E-${project.toUpperCase()}-`;
test.afterAll(async ({}, testInfo) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  await sql`delete from public.items where category = ${E2E_CATEGORY} and code like ${codePrefix(testInfo.project.name) + "%"}`;
  await sql.end();
});

test("03: item list shows base units and conversions clearly (ลัง 12 ขวด = 8,400 มล., แผง = 30)", async ({ page }) => {
  await signInAs(page, "U-ADMIN");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "วัตถุดิบ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "วัตถุดิบ" })).toBeVisible();

  const fish = row(page, "FISH-SAUCE");
  await expect(fish).toContainText("น้ำปลา");
  await expect(fish).toContainText("มล. (มิลลิลิตร)");
  await expect(fish).toContainText("1 ลัง 12 ขวด = 8,400 มล.");
  await expect(fish).toContainText("1 ขวด 700 มล. = 700 มล.");
  await expect(fish).toContainText("FIFO");
  await expect(fish).toContainText("คลังกลาง 16,800 มล.");
  await expect(fish).toContainText("540 วัน");

  const egg = row(page, "EGG");
  await expect(egg).toContainText("1 แผง = 30 ชิ้น");
  await expect(egg).toContainText("FEFO");

  for (const i of mock.master.items) await expect(row(page, i.code)).toBeVisible();
  await noSideScroll(page);
  await shot(page, "03-items-list");
});

test("03: search and filter by category", async ({ page }) => {
  await signInAs(page, "U-ADMIN");
  await page.goto("/items");

  await page.getByRole("searchbox", { name: "ค้นหา" }).fill("น้ำปลา");
  await page.getByRole("button", { name: "ค้นหา" }).click();
  await expect(page).toHaveURL(/q=/);
  await expect(page.getByTestId("item-count")).toHaveText(/^พบ 1 จาก \d+ รายการ$/);
  await expect(row(page, "FISH-SAUCE")).toBeVisible();
  await expect(row(page, "EGG")).toHaveCount(0);

  const seasoning = mock.master.items.filter((i) => i.category === "เครื่องปรุง");
  await page.getByRole("searchbox", { name: "ค้นหา" }).fill("");
  await page.getByRole("combobox", { name: "หมวด" }).selectOption("เครื่องปรุง");
  await page.getByRole("button", { name: "ค้นหา" }).click();
  await expect(page.getByTestId("item-count")).toHaveText(new RegExp(`^พบ ${seasoning.length} จาก \\d+ รายการ$`));
  for (const i of seasoning) await expect(row(page, i.code)).toBeVisible();
  await expect(row(page, "PORK-MINCED")).toHaveCount(0);

  // Search by code within the category.
  await page.getByRole("searchbox", { name: "ค้นหา" }).fill("oyster");
  await page.getByRole("button", { name: "ค้นหา" }).click();
  await expect(page.getByTestId("item-count")).toHaveText(/^พบ 1 จาก \d+ รายการ$/);
  await expect(row(page, "OYSTER-SAUCE")).toBeVisible();

  await page.getByRole("searchbox", { name: "ค้นหา" }).fill("ไม่มีวัตถุดิบนี้");
  await page.getByRole("button", { name: "ค้นหา" }).click();
  await expect(page.getByText("ไม่พบวัตถุดิบที่ตรงกับการค้นหา")).toBeVisible();
});

test("03: admin creates an item, manages its units and edits it", async ({ page }) => {
  const code = `${codePrefix(test.info().project.name)}${Date.now()}`;
  await signInAs(page, "U-ADMIN");
  await page.goto("/items");
  await page.getByRole("link", { name: "เพิ่มวัตถุดิบ" }).click();

  const form = page.getByRole("form", { name: "เพิ่มวัตถุดิบ" });
  await form.getByLabel("รหัสวัตถุดิบ").fill(code);
  await form.getByLabel("ชื่อวัตถุดิบ").fill("น้ำส้มสายชูทดสอบ");
  await form.getByLabel("หมวด").fill(E2E_CATEGORY);
  await form.getByLabel("หน่วยฐาน").selectOption("ml");
  await expect(form.getByTestId("unit-suffix").filter({ hasText: "มล." })).toHaveCount(2);
  await form.getByLabel("กติกาล็อต").selectOption("FIFO");
  await form.getByLabel("การจัดเก็บ").selectOption("dry");
  await form.getByLabel("อายุเก็บ").fill("365");
  await form.getByLabel("จุดสั่งซื้อ คลังกลาง").fill("6000");
  await form.getByLabel("จุดสั่งซื้อ แต่ละสาขา").fill("1000");
  await shot(page, "03-items-new");
  await form.getByRole("button", { name: "เพิ่มวัตถุดิบ" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "น้ำส้มสายชูทดสอบ" })).toBeVisible();
  await expect(page.getByText("เพิ่มวัตถุดิบแล้ว")).toBeVisible();
  await expect(page.getByTestId("unit-base")).toContainText("มล. (มิลลิลิตร)");

  // Add units.
  const add = page.getByRole("form", { name: "เพิ่มหน่วยแปลง" });
  await add.getByLabel("ชื่อหน่วย").fill("ขวด 750 มล.");
  await add.getByLabel("จำนวนหน่วยฐานต่อ 1 หน่วยนี้").fill("750");
  await add.getByRole("button", { name: "เพิ่มหน่วยแปลง" }).click();
  await expect(page.getByTestId("unit-ขวด 750 มล.")).toContainText("1 ขวด 750 มล. = 750 มล.");
  await add.getByLabel("ชื่อหน่วย").fill("ลัง 12 ขวด");
  await add.getByLabel("จำนวนหน่วยฐานต่อ 1 หน่วยนี้").fill("9000");
  await add.getByRole("button", { name: "เพิ่มหน่วยแปลง" }).click();
  await expect(page.getByTestId("unit-ลัง 12 ขวด")).toContainText("1 ลัง 12 ขวด = 9,000 มล.");

  // A base-unit code is not a conversion: rejected with a Thai message.
  await add.getByLabel("ชื่อหน่วย").fill("ml");
  await add.getByLabel("จำนวนหน่วยฐานต่อ 1 หน่วยนี้").fill("1");
  await add.getByRole("button", { name: "เพิ่มหน่วยแปลง" }).click();
  await expect(add.getByRole("alert")).toContainText("หน่วยฐาน (g, ml, pc) แปลงเป็น 1 อยู่แล้ว");

  // Correct the case factor.
  const kase = page.getByTestId("unit-ลัง 12 ขวด");
  await kase.getByLabel("อัตราแปลงของ ลัง 12 ขวด").fill("8400");
  await kase.getByRole("button", { name: "บันทึก" }).click();
  await expect(page.getByTestId("unit-ลัง 12 ขวด")).toContainText("1 ลัง 12 ขวด = 8,400 มล.");

  // Try the conversion with the same rule the database uses.
  await page.getByRole("combobox", { name: "หน่วย", exact: true }).selectOption("ลัง 12 ขวด");
  await page.getByRole("spinbutton", { name: "จำนวน", exact: true }).fill("2");
  await expect(page.getByTestId("conversion-result")).toHaveText("= 16,800 มล.");

  // Delete a unit.
  await page.getByTestId("unit-ขวด 750 มล.").getByRole("button", { name: "ลบ ขวด 750 มล." }).click();
  await expect(page.getByTestId("unit-ขวด 750 มล.")).toHaveCount(0);

  // Edit item fields; code and base unit stay fixed.
  const edit = page.getByRole("form", { name: "แก้ไขวัตถุดิบ" });
  await expect(edit.getByLabel("รหัสวัตถุดิบ")).toBeDisabled();
  await expect(edit.getByLabel("หน่วยฐาน")).toBeDisabled();
  await edit.getByLabel("กติกาล็อต").selectOption("FEFO");
  await edit.getByLabel("จุดสั่งซื้อ แต่ละสาขา").fill("1500");
  await edit.getByLabel("เหตุผลการแก้ไข (ถ้ามี)").fill("ทดสอบ");
  await edit.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
  await expect(edit.getByRole("status")).toHaveText("บันทึกข้อมูลวัตถุดิบแล้ว");
  await noSideScroll(page);
  await shot(page, "03-items-detail-admin");

  await page.goto(`/items?category=${encodeURIComponent(E2E_CATEGORY)}&q=${code}`);
  const created = row(page, code);
  await expect(created).toContainText("1 ลัง 12 ขวด = 8,400 มล.");
  await expect(created).toContainText("FEFO");
  await expect(created).toContainText("สาขา 1,500 มล.");
});

test("03: non-admin reads items but cannot change them", async ({ page }) => {
  await signInAs(page, "U-MGR-SIAM");
  await page.goto("/items");
  await expect(row(page, "EGG")).toContainText("1 แผง = 30 ชิ้น");
  await expect(page.getByRole("link", { name: "เพิ่มวัตถุดิบ" })).toHaveCount(0);

  await row(page, "FISH-SAUCE").getByRole("link", { name: "น้ำปลา" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "น้ำปลา" })).toBeVisible();
  await expect(page.getByTestId("unit-ลัง 12 ขวด")).toContainText("1 ลัง 12 ขวด = 8,400 มล.");
  await expect(page.getByRole("button", { name: /บันทึก|ลบ|เพิ่มหน่วยแปลง/ })).toHaveCount(0);
  await expect(page.getByText("FIFO — รับก่อน ใช้ก่อน")).toBeVisible();
  await expect(page.getByText("16,800 มล.")).toBeVisible();
  await page.getByRole("combobox", { name: "หน่วย", exact: true }).selectOption("ลัง 12 ขวด");
  await expect(page.getByTestId("conversion-result")).toHaveText("= 8,400 มล.");
  await noSideScroll(page);
  await shot(page, "03-items-detail-readonly");

  const response = await page.goto("/items/new");
  expect(response?.status()).toBe(404);
});
