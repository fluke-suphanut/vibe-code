import { expect, test } from "@playwright/test";
import { mock } from "../mock-data";
import { signInAs } from "./helpers";

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "ระบบสต็อก" })).toBeVisible();
});

test("wrong password shows a Thai error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill("mgr.siam@stock.test");
  await page.getByLabel("รหัสผ่าน").fill("wrong-password");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "อีเมล" })).toHaveText("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
});

test("S08: branch manager sees only their branch, with no site switcher", async ({ page }) => {
  await signInAs(page, "U-MGR-SIAM");
  await expect(page.getByTestId("site-current")).toHaveText("สาขาสยาม");
  await expect(page.getByTestId("site-switcher")).toHaveCount(0);
  await expect(page.getByTestId("accessible-sites")).toHaveText("site ที่เข้าถึงได้: สาขาสยาม");
});

test("executive can switch between all sites, and sign out", async ({ page }) => {
  await signInAs(page, "U-EXEC");
  const switcher = page.getByTestId("site-switcher");
  // Every seeded site plus "ทุก site"; other specs may add sites of their own while this runs.
  for (const name of ["ทุก site", ...mock.master.sites.map((s) => s.name_th)]) {
    await expect(switcher.locator("option", { hasText: name })).toHaveCount(1);
  }
  await switcher.selectOption("BR-ARI");
  await expect(page.getByRole("heading", { level: 1 }).locator("..")).toContainText("สาขาอารีย์");
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
