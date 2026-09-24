import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { signInAs } from "./helpers";

// Settings screens (ticket 02). Each test creates records with a per-run code and removes them
// again, so reruns and the other e2e files see the seeded baseline.

const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const run = `${Date.now().toString(36).toUpperCase()}`;

test.afterAll(async () => {
  await sql`delete from auth.users where email like 'e2e-%@stock.test'`;
  await sql`delete from public.locations where code like 'E2E-%'`;
  await sql`delete from public.sites where code like 'E2E-%'`;
  await sql.end();
});

// Our Notice alerts; Next's empty route announcer also has role=alert.
const alert = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)");
const status = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test("admin adds, edits and deactivates a site and its location, with reasons in the history", async ({ page }, info) => {
  const code = `E2E-${info.project.name.toUpperCase()}-${run}`;
  const name = `สาขาทดสอบ ${info.project.name}`;
  await signInAs(page, "U-ADMIN");
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ตั้งค่า" }).click();
  await expect(page).toHaveURL(/\/settings\/sites$/);
  await expect(page.getByTestId("sites-table")).toContainText("สาขาสยาม");

  // Add: a missing reason is refused and keeps what was typed.
  const create = page.getByTestId("create-site-form");
  await create.getByLabel("รหัส site").fill(code);
  await create.getByLabel("ชื่อ").fill(name);
  await create.getByRole("button", { name: "เพิ่ม site" }).click();
  await expect(alert(page)).toHaveText("กรุณาระบุเหตุผล");
  await expect(create.getByLabel("รหัส site")).toHaveValue(code);
  await create.getByLabel("เหตุผล").fill("เปิดสาขาใหม่");
  await create.getByRole("button", { name: "เพิ่ม site" }).click();
  await expect(status(page, "เพิ่ม site แล้ว")).toBeVisible();
  await expect(page.getByTestId("sites-table")).toContainText(code);

  // Edit and deactivate.
  await page.getByRole("link", { name: `แก้ไข ${name}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  const edit = page.getByTestId("edit-site-form");
  await edit.getByLabel("ชื่อ").fill(`${name} (ปิดปรับปรุง)`);
  await edit.getByLabel(/^ใช้งาน/).uncheck();
  await edit.getByLabel("เหตุผล").fill("ปิดปรับปรุงร้าน");
  await edit.getByRole("button", { name: "บันทึก" }).click();
  await expect(status(page, "บันทึกแล้ว")).toBeVisible();
  const history = page.getByTestId("audit-table");
  await expect(history).toContainText("ปิดปรับปรุงร้าน");
  await expect(history).toContainText(`ชื่อ: ${name} → ${name} (ปิดปรับปรุง)`);
  await expect(history).toContainText("ใช้งาน: ใช่ → ไม่ใช่");
  await expect(history).toContainText("อรุณ ผู้ดูแล");

  // Location: add, deactivate, delete.
  const loc = `${code}-FRIDGE`;
  const addLoc = page.getByTestId("create-location-form");
  await addLoc.getByLabel("รหัสจุดเก็บ").fill(loc);
  await addLoc.getByLabel("ชื่อ").fill("ตู้เย็นทดสอบ");
  await addLoc.getByLabel("เหตุผล").fill("ติดตั้งตู้ใหม่");
  await addLoc.getByRole("button", { name: "เพิ่มจุดเก็บ" }).click();
  await expect(page.getByTestId("locations-table")).toContainText(loc);

  // The site now has a location, so it cannot be deleted.
  const del = page.getByTestId("delete-site-form");
  await del.getByLabel("เหตุผล").fill("สร้างผิด");
  await del.getByRole("button", { name: "ลบ site" }).click();
  await expect(alert(page)).toHaveText("ลบ site นี้ไม่ได้เพราะมีข้อมูลอ้างอิง ให้ปิดใช้งานแทน");

  await page.getByRole("link", { name: `แก้ไข ${loc}` }).click();
  const editLoc = page.getByTestId("edit-location-form");
  await editLoc.getByLabel(/^ใช้งาน/).uncheck();
  await editLoc.getByLabel("เหตุผล").fill("ตู้เสีย");
  await editLoc.getByRole("button", { name: "บันทึก" }).click();
  await expect(page.getByTestId("audit-table")).toContainText("ตู้เสีย");
  const delLoc = page.getByTestId("delete-location-form");
  await delLoc.getByLabel("เหตุผล").fill("ไม่ได้ใช้");
  await delLoc.getByRole("button", { name: "ลบจุดเก็บ" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${name} (ปิดปรับปรุง)`);
  await expect(page.getByTestId("locations-table")).toHaveCount(0);

  // With no references left, the site can be deleted.
  await page.getByTestId("delete-site-form").getByLabel("เหตุผล").fill("สร้างผิด");
  await page.getByTestId("delete-site-form").getByRole("button", { name: "ลบ site" }).click();
  await expect(page).toHaveURL(/\/settings\/sites$/);
  await expect(page.getByTestId("sites-table")).not.toContainText(code);

  // The history page keeps every change, with who, why and before/after.
  await page.getByRole("navigation", { name: "เมนูตั้งค่า" }).getByRole("link", { name: "ประวัติการแก้ไข" }).click();
  const all = page.getByTestId("audit-table");
  for (const reason of ["เปิดสาขาใหม่", "ปิดปรับปรุงร้าน", "ติดตั้งตู้ใหม่", "ตู้เสีย", "ไม่ได้ใช้", "สร้างผิด"]) {
    await expect(all).toContainText(reason);
  }
  await page.getByRole("link", { name: "จุดเก็บ", exact: true }).click();
  await expect(page).toHaveURL(/entity=location/);
  await expect(page.getByTestId("audit-table")).not.toContainText("เปิดสาขาใหม่");
});

test("admin creates a user with several roles and chosen sites, who then sees only those sites", async ({
  page,
  browser,
}, info) => {
  const email = `e2e-${info.project.name}-${run.toLowerCase()}@stock.test`;
  await signInAs(page, "U-ADMIN");
  await page.goto("/settings/users");
  await expect(page.getByTestId("users-table")).toContainText("นภา ผจก.สยาม");
  await page.getByRole("link", { name: "เพิ่มผู้ใช้" }).click();

  const form = page.getByTestId("create-user-form");
  await form.getByLabel("ชื่อ-นามสกุล").fill("มานี ทดสอบ");
  await form.getByLabel("อีเมล").fill(email);
  await form.getByLabel("รหัสผ่านเริ่มต้น").fill("e2e-pass-1234");
  await form.getByLabel("ผู้จัดการสาขา").check();
  await form.getByLabel("พนักงานคลังกลาง").check();
  await form.getByLabel("เหตุผล").fill("พนักงานใหม่");
  await form.getByRole("button", { name: "สร้างผู้ใช้" }).click();
  await expect(alert(page)).toHaveText("กรุณาเลือก site อย่างน้อยหนึ่งแห่ง หรือเลือกทุก site");
  await form.getByLabel("สาขาอารีย์ (BR-ARI)").check();
  await form.getByLabel("คลังกลาง บางนา (CW)").check();
  await form.getByRole("button", { name: "สร้างผู้ใช้" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("มานี ทดสอบ");
  await expect(status(page, "สร้างผู้ใช้แล้ว")).toBeVisible();
  const history = page.getByTestId("audit-table");
  await expect(history).toContainText("พนักงานใหม่");
  await expect(history).toContainText("บทบาท: พนักงานคลังกลาง, ผู้จัดการสาขา");
  await expect(history).toContainText("site ที่เข้าถึง: BR-ARI, CW");

  // The new user signs in and sees exactly the granted sites, and no settings menu.
  const other = await signInWithPassword(browser, email, "e2e-pass-1234");
  await expect(other.getByTestId("accessible-sites")).toHaveText("site ที่เข้าถึงได้: คลังกลาง บางนา, สาขาอารีย์");
  await expect(other.getByRole("link", { name: "ตั้งค่า" })).toHaveCount(0);
  await other.context().close();

  // Grant every site, then deactivate: the login is refused afterwards.
  const edit = page.getByTestId("edit-user-form");
  await edit.getByLabel("ทุก site (รวม site ที่เพิ่มภายหลัง)").check();
  await edit.getByLabel(/^ใช้งาน/).uncheck();
  await edit.getByLabel("เหตุผล").fill("ลาออก");
  await edit.getByRole("button", { name: "บันทึก" }).click();
  await expect(status(page, "บันทึกแล้ว")).toBeVisible();
  await expect(history).toContainText("ลาออก");
  await expect(history).toContainText("ใช้งาน: ใช่ → ไม่ใช่");

  const blocked = await browser.newPage();
  await blocked.goto("/login");
  await blocked.getByLabel("อีเมล").fill(email);
  await blocked.getByLabel("รหัสผ่าน").fill("e2e-pass-1234");
  await blocked.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(blocked.getByRole("alert").filter({ hasText: "อีเมล" })).toHaveText("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  await blocked.context().close();
});

test("admin cannot remove their own admin role", async ({ page }) => {
  await signInAs(page, "U-ADMIN");
  await page.goto("/settings/users");
  await page.getByRole("link", { name: "แก้ไข อรุณ ผู้ดูแล" }).click();
  const edit = page.getByTestId("edit-user-form");
  await edit.getByLabel("ผู้ดูแลระบบ").uncheck();
  await edit.getByLabel("ผู้บริหาร").check();
  await edit.getByLabel("เหตุผล").fill("ทดสอบ");
  await edit.getByRole("button", { name: "บันทึก" }).click();
  await expect(alert(page)).toHaveText("ไม่สามารถถอดบทบาทผู้ดูแลระบบหรือปิดใช้งานบัญชีของตัวเองได้");
});

for (const actor of ["U-MGR-SIAM", "U-EXEC"]) {
  test(`${actor} has no settings menu and cannot open the settings screens`, async ({ page }) => {
    await signInAs(page, actor);
    await expect(page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "ตั้งค่า" })).toHaveCount(
      0,
    );
    for (const path of ["/settings/sites", "/settings/sites/BR-SIAM", "/settings/users", "/settings/users/new", "/settings/history"]) {
      await page.goto(path);
      await expect(alert(page)).toHaveText("หน้านี้สำหรับผู้ดูแลระบบเท่านั้น");
      await expect(page.getByRole("table")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /เพิ่ม|บันทึก|ลบ|สร้าง/ })).toHaveCount(0);
    }
  });

  test(`${actor} cannot run a settings action even with the admin's form open`, async ({ page, browser }, info) => {
    const code = `E2E-DENY-${info.project.name.toUpperCase()}-${run}`;
    await signInAs(page, "U-ADMIN");
    await page.goto("/settings/sites");
    const form = page.getByTestId("create-site-form");
    await form.getByLabel("รหัส site").fill(code);
    await form.getByLabel("ชื่อ").fill("ไม่ควรถูกสร้าง");
    await form.getByLabel("เหตุผล").fill("ทดสอบสิทธิ์");

    // Swap the session for the non-admin's, then submit the admin form.
    const other = await browser.newPage();
    await signInAs(other, actor);
    const cookies = await other.context().cookies();
    await other.context().close();
    await page.context().clearCookies();
    await page.context().addCookies(cookies);
    await form.getByRole("button", { name: "เพิ่ม site" }).click();
    await expect(alert(page)).toHaveText("คุณไม่มีสิทธิ์ทำรายการนี้");
    const rows = await sql`select 1 from public.sites where code = ${code}`;
    expect(rows).toHaveLength(0);
  });
}

async function signInWithPassword(browser: Browser, email: string, password: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill(email);
  await page.getByLabel("รหัสผ่าน").fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("button", { name: "ออกจากระบบ" })).toBeVisible();
  return page;
}
