import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock } from "../mock-data";
import { signInAs } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

const item = (code: string) => mock.master.items.find((i) => i.code === code)!;
const price = (supplier: string, code: string) =>
  mock.master.supplier_prices.find((p) => p.supplier === supplier && p.item === code)!;
const supplier = (code: string) => mock.master.suppliers.find((s) => s.code === code)!;
const thb = (n: number) => `฿${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// POs and suppliers created here carry the project name so each project removes only its own,
// and the seeded baseline stays untouched for reruns and other specs.
const tag = (project: string) => `E2E-${project.toUpperCase()}`;
test.afterAll(async ({}, testInfo) => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const t = tag(testInfo.project.name);
  const pos = await sql`delete from public.purchase_orders where reason like ${"%" + t + "%"} returning code`;
  if (pos.length) {
    await sql`delete from public.audit_log where entity = 'purchase_order' and entity_id in ${sql(pos.map((p) => p.code))}`;
  }
  await sql`delete from public.audit_log where entity = 'supplier' and entity_id like ${t + "-%"}`;
  await sql`delete from public.suppliers where code like ${t + "-%"}`;
  await sql.end();
});

async function as(browser: Browser, user: string) {
  const context = await browser.newContext({ viewport: test.info().project.use.viewport ?? undefined });
  const page = await context.newPage();
  await signInAs(page, user);
  return page;
}

test("05: PO list filters by status and shows supplier, status and total", async ({ page }) => {
  await signInAs(page, "U-PURCH");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ใบสั่งซื้อ" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ใบสั่งซื้อ" })).toBeVisible();
  for (const po of mock.documents.purchase_orders) await expect(page.getByTestId(`po-${po.code}`)).toBeVisible();

  const po2 = mock.documents.purchase_orders.find((p) => p.code === "PO-2609-002")!;
  const row = page.getByTestId("po-PO-2609-002");
  await expect(row).toContainText(supplier(po2.supplier).name_th);
  await expect(row).toContainText("รออนุมัติ");
  await expect(row).toContainText(thb(po2.lines.reduce((n, l) => n + l.qty * l.unit_price_thb, 0)));
  await expect(row).toContainText(mock.master.users.find((u) => u.code === "U-DUAL")!.name_th);

  const filters = page.getByRole("navigation", { name: "กรองตามสถานะ" });
  await filters.getByRole("link", { name: /^รออนุมัติ/ }).click();
  await expect(page).toHaveURL(/status=pending_approval/);
  await expect(page.getByTestId("po-PO-2609-002")).toBeVisible();
  await expect(page.getByTestId("po-PO-2609-004")).toBeVisible();
  await expect(page.getByTestId("po-PO-2609-003")).toHaveCount(0);
  await expect(page.getByTestId("po-PO-2609-001")).toHaveCount(0);
  await noSideScroll(page);
  await shot(page, "05-po-list-pending");

  await filters.getByRole("link", { name: /^ถูกปฏิเสธ/ }).click();
  await expect(page.getByTestId("po-PO-2609-005")).toBeVisible();
  await expect(page.getByTestId("po-PO-2609-002")).toHaveCount(0);
});

test("S01: approver page shows qty, price, supplier, reason and total; self-approval and unapproved send are blocked", async ({
  browser,
}) => {
  // Step 1: U-DUAL created PO-2609-002, so the page offers no approve/reject.
  const dual = await as(browser, "U-DUAL");
  await dual.goto("/purchase-orders");
  await dual.getByTestId("po-PO-2609-002").getByRole("link", { name: "PO-2609-002" }).click();
  await expect(dual.getByRole("heading", { level: 1, name: "PO-2609-002" })).toBeVisible();
  await expect(dual.getByText("จึงอนุมัติหรือปฏิเสธไม่ได้")).toBeVisible();
  await expect(dual.getByRole("button", { name: "อนุมัติ" })).toHaveCount(0);
  await dual.context().close();

  // Step 2: branch staff has no purchasing screens at all.
  const staff = await as(browser, "U-STAFF-SIAM");
  await expect(
    staff.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ใบสั่งซื้อ" }),
  ).toHaveCount(0);
  expect((await staff.goto("/purchase-orders"))?.status()).toBe(404);
  await staff.context().close();

  // Step 3's screen: the approver sees everything needed to decide.
  const approver = await as(browser, "U-APPROVER");
  await approver.goto("/purchase-orders?status=pending_approval");
  await approver.getByRole("link", { name: "PO-2609-002" }).click();
  const po2 = mock.documents.purchase_orders.find((p) => p.code === "PO-2609-002")!;
  await expect(approver.getByTestId("po-reason")).toHaveText(po2.reason);
  await expect(approver.getByText(supplier(po2.supplier).name_th).first()).toBeVisible();
  await expect(approver.getByTestId("po-total")).toHaveText(
    thb(po2.lines.reduce((n, l) => n + l.qty * l.unit_price_thb, 0)),
  );
  const coconut = approver.getByTestId("po-line-COCONUT-MILK");
  await expect(coconut).toContainText("2 ลัง 12 กล่อง");
  await expect(coconut).toContainText("24,000 มล.");
  await expect(coconut).toContainText(`${thb(720)} / ลัง 12 กล่อง`);
  await expect(coconut).toContainText(thb(1440));
  await expect(coconut).toContainText("ตามราคาตกลง");
  await expect(approver.getByTestId("po-line-EGG")).toContainText("300 ชิ้น");
  await expect(approver.getByRole("form", { name: "อนุมัติ PO" })).toBeVisible();
  await expect(approver.getByRole("form", { name: "ปฏิเสธ PO" })).toBeVisible();
  await noSideScroll(approver);
  await shot(approver, "05-po-approval");

  // A price above the agreed one is flagged for the approver (PO-2609-005, rejected for it).
  await approver.goto("/purchase-orders?status=rejected");
  await approver.getByRole("link", { name: "PO-2609-005" }).click();
  await expect(approver.getByRole("alert").filter({ hasText: "ถูกปฏิเสธโดย" })).toContainText(
    mock.documents.purchase_orders.find((p) => p.code === "PO-2609-005")!.rejection_reason!,
  );
  await expect(approver.getByTestId("po-line-STRAW-MUSHROOM")).toContainText(
    `สูงกว่าราคาตกลง ${thb(price("SUP-VEG", "STRAW-MUSHROOM").price_thb)}`,
  );
  await approver.context().close();

  // Step 4: a draft offers "submit for approval", never "send to supplier".
  const purch = await as(browser, "U-PURCH");
  await purch.goto("/purchase-orders?status=draft");
  await purch.getByRole("link", { name: "PO-2609-003" }).click();
  await expect(purch.getByRole("button", { name: "ส่งอนุมัติ" })).toBeVisible();
  await expect(purch.getByRole("button", { name: "ส่งให้ผู้ขาย" })).toHaveCount(0);
  await purch.context().close();
});

test("05: create a PO with prices from supplier_prices, reject, revise, approve and send", async ({ browser }) => {
  const t = tag(test.info().project.name);
  const egg = item("EGG");
  const coconut = item("COCONUT-MILK");
  const eggPrice = price("SUP-DRY", "EGG");
  const coconutPrice = price("SUP-DRY", "COCONUT-MILK");

  // U-DUAL writes the PO: prices start from the supplier's agreed price for the item and unit.
  const dual = await as(browser, "U-DUAL");
  await dual.goto("/purchase-orders");
  await dual.getByRole("link", { name: "สร้างใบสั่งซื้อ" }).click();
  const form = dual.getByRole("form", { name: "สร้างใบสั่งซื้อ" });
  await form.getByLabel("ผู้ขาย").selectOption({ label: `${supplier("SUP-DRY").name_th} (SUP-DRY)` });
  await form.getByLabel("เหตุผลการสั่งซื้อ").fill(`ไข่และกะทิสำหรับสัปดาห์หน้า ${t}`);

  const line1 = form.getByTestId("po-line-1");
  await line1.getByLabel("วัตถุดิบ รายการที่ 1").selectOption({ label: `${egg.name_th} (EGG)` });
  await expect(line1.getByLabel("หน่วยซื้อ รายการที่ 1")).toHaveValue(eggPrice.purchase_unit);
  await expect(line1.getByLabel("ราคาต่อหน่วยซื้อ (บาท) รายการที่ 1")).toHaveValue(String(eggPrice.price_thb));
  await line1.getByLabel("จำนวน รายการที่ 1").fill("2");
  await expect(line1).toContainText("ต่ำกว่าขั้นต่ำของผู้ขาย 5 แผง");
  await line1.getByLabel("จำนวน รายการที่ 1").fill("10");
  await expect(line1.getByTestId("line-base")).toHaveText("= 300 ชิ้น");
  await expect(line1.getByTestId("line-amount")).toContainText(thb(10 * eggPrice.price_thb));

  await form.getByRole("button", { name: "เพิ่มรายการ" }).click();
  const line2 = form.getByTestId("po-line-2");
  await line2.getByLabel("วัตถุดิบ รายการที่ 2").selectOption({ label: `${coconut.name_th} (COCONUT-MILK)` });
  await expect(line2.getByLabel("ราคาต่อหน่วยซื้อ (บาท) รายการที่ 2")).toHaveValue(String(coconutPrice.price_thb));
  await line2.getByLabel("จำนวน รายการที่ 2").fill("2");
  await expect(line2.getByTestId("line-base")).toHaveText("= 24,000 มล.");
  // A unit without an agreed price clears the price so the buyer must type one.
  await line2.getByLabel("หน่วยซื้อ รายการที่ 2").selectOption("กล่อง 1 ลิตร");
  await expect(line2.getByLabel("ราคาต่อหน่วยซื้อ (บาท) รายการที่ 2")).toHaveValue("");
  await line2.getByLabel("หน่วยซื้อ รายการที่ 2").selectOption(coconutPrice.purchase_unit);
  await expect(line2.getByLabel("ราคาต่อหน่วยซื้อ (บาท) รายการที่ 2")).toHaveValue(String(coconutPrice.price_thb));
  const total = 10 * eggPrice.price_thb + 2 * coconutPrice.price_thb;
  await expect(form.getByTestId("po-total")).toHaveText(`ยอดรวม ${thb(total)}`);
  await noSideScroll(dual);
  await shot(dual, "05-po-new");

  await form.getByRole("button", { name: "บันทึกและส่งอนุมัติ" }).click();
  await expect(dual.getByText("บันทึกและส่งอนุมัติแล้ว")).toBeVisible();
  const heading = dual.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/^PO-\d{4}-\d{3}$/);
  const code = (await heading.textContent())!;
  const url = dual.url();
  await expect(dual.getByText("รออนุมัติ").first()).toBeVisible();
  await expect(dual.getByTestId("po-total")).toHaveText(thb(total));
  // Self-approval ban: U-DUAL is also an approver but wrote this PO.
  await expect(dual.getByText("จึงอนุมัติหรือปฏิเสธไม่ได้")).toBeVisible();

  // Another approver rejects it with a reason.
  const approver = await as(browser, "U-APPROVER");
  await approver.goto(url);
  const reject = approver.getByRole("form", { name: "ปฏิเสธ PO" });
  await reject.getByLabel("เหตุผลที่ปฏิเสธ").fill("ไข่ต่อราคาได้ 125 บาท");
  await reject.getByRole("button", { name: "ปฏิเสธ" }).click();
  await expect(approver.getByRole("status").filter({ hasText: "ปฏิเสธ PO แล้ว" })).toBeVisible();
  await expect(approver.getByRole("alert").filter({ hasText: "ถูกปฏิเสธโดย" })).toContainText("ไข่ต่อราคาได้ 125 บาท");
  await expect(approver.getByRole("form", { name: "อนุมัติ PO" })).toHaveCount(0);

  // U-DUAL revises the rejected PO; it returns to draft and is resubmitted.
  await dual.goto(url);
  await dual.getByRole("link", { name: "แก้ไขและส่งใหม่" }).click();
  const edit = dual.getByRole("form", { name: `แก้ไข ${code}` });
  await edit.getByLabel("ราคาต่อหน่วยซื้อ (บาท) รายการที่ 1").fill("125");
  const revised = 10 * 125 + 2 * coconutPrice.price_thb;
  await expect(edit.getByTestId("po-total")).toHaveText(`ยอดรวม ${thb(revised)}`);
  await edit.getByRole("button", { name: "บันทึกและส่งอนุมัติ" }).click();
  await expect(dual.getByText("บันทึกและส่งอนุมัติแล้ว")).toBeVisible();
  await expect(dual.getByTestId("po-total")).toHaveText(thb(revised));
  await dual.context().close();

  // The approver approves.
  await approver.goto(url);
  await expect(approver.getByTestId("po-line-EGG")).toContainText("ต่ำกว่าราคาตกลง");
  const approve = approver.getByRole("form", { name: "อนุมัติ PO" });
  await approve.getByLabel("หมายเหตุการอนุมัติ (ถ้ามี)").fill("ราคาตามที่ต่อได้");
  await approve.getByRole("button", { name: "อนุมัติ" }).click();
  await expect(approver.getByRole("status").filter({ hasText: "อนุมัติ PO แล้ว" })).toBeVisible();
  await expect(approver.getByRole("list", { name: "ประวัติ PO" })).toContainText("ราคาตามที่ต่อได้");
  await approver.context().close();

  // Only now can purchasing send it to the supplier.
  const purch = await as(browser, "U-PURCH");
  await purch.goto(url);
  await purch.getByRole("button", { name: "ส่งให้ผู้ขาย" }).click();
  await expect(purch.getByRole("status").filter({ hasText: "บันทึกการส่ง PO ให้ผู้ขายแล้ว" })).toBeVisible();
  await expect(purch.getByText("ส่งผู้ขายแล้ว").first()).toBeVisible();
  const history = purch.getByRole("list", { name: "ประวัติ PO" });
  for (const step of ["สร้าง", "ปฏิเสธ", "ส่งอนุมัติ", "อนุมัติ", "ส่งผู้ขาย"])
    await expect(history).toContainText(step);
  await noSideScroll(purch);
  await shot(purch, "05-po-sent");
  await purch.context().close();
});

test("05: supplier page lists suppliers with prices; purchasing adds a supplier and a price", async ({ page }) => {
  const t = tag(test.info().project.name);
  await signInAs(page, "U-PURCH");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ผู้ขาย" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ผู้ขาย" })).toBeVisible();
  for (const s of mock.master.suppliers) await expect(page.getByTestId(`supplier-${s.code}`)).toContainText(s.name_th);
  const eggRow = page.getByTestId("supplier-SUP-DRY").getByTestId("price-EGG");
  await expect(eggRow).toContainText("แผง");
  await expect(eggRow).toContainText("= 30 ชิ้น");
  await expect(eggRow).toContainText(thb(130));
  await expect(eggRow).toContainText("4.3333 บาท / ชิ้น");
  await expect(eggRow).toContainText("5 แผง");
  await noSideScroll(page);
  await shot(page, "05-suppliers");

  const code = `${t}-${Date.now()}`;
  await page.getByRole("link", { name: "เพิ่มผู้ขาย" }).click();
  const create = page.getByRole("form", { name: "เพิ่มผู้ขาย" });
  await create.getByLabel("รหัสผู้ขาย").fill(code);
  await create.getByLabel("ชื่อผู้ขาย").fill("ร้านมะนาวทดสอบ");
  await create.getByLabel("ช่องทางติดต่อ").fill("line: @lime-test");
  await create.getByLabel("ระยะเวลาส่งของ (วัน)").fill("2");
  await create.getByRole("button", { name: "เพิ่มผู้ขาย" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ร้านมะนาวทดสอบ" })).toBeVisible();
  await expect(page.getByText("ยังไม่มีราคาตกลงกับผู้ขายนี้")).toBeVisible();

  const priceForm = page.getByRole("form", { name: "บันทึกราคา" });
  await priceForm.getByLabel(/^วัตถุดิบ/).selectOption({ label: `${item("LIME").name_th} (LIME)` });
  await priceForm.getByLabel(/^หน่วยซื้อ/).selectOption("ถุง 100 ลูก");
  await priceForm.getByLabel(/^ราคาต่อหน่วยซื้อ/).fill("240");
  await priceForm.getByRole("button", { name: "บันทึกราคา" }).click();
  await expect(page.getByTestId("price-LIME")).toContainText(thb(240));
  await expect(page.getByTestId("price-LIME")).toContainText("2.4 บาท / ชิ้น");

  await page.getByRole("button", { name: `ลบราคา ${item("LIME").name_th} ถุง 100 ลูก` }).click();
  await expect(page.getByTestId("price-LIME")).toHaveCount(0);
  await noSideScroll(page);
});

test("05: non-editors read suppliers but cannot change them", async ({ page }) => {
  await signInAs(page, "U-WH");
  await page.goto("/suppliers");
  await expect(page.getByTestId("supplier-SUP-MEAT")).toContainText(thb(145));
  await expect(page.getByRole("link", { name: "เพิ่มผู้ขาย" })).toHaveCount(0);
  await page.getByRole("link", { name: supplier("SUP-MEAT").name_th }).click();
  await expect(page.getByRole("form", { name: "บันทึกราคา" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /ลบราคา/ })).toHaveCount(0);
  expect((await page.goto("/suppliers/new"))?.status()).toBe(404);
  expect((await page.goto("/purchase-orders/new"))?.status()).toBe(404);
});
