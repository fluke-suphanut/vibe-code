import { expect, test } from "@playwright/test";

test("sign-in page shows the brand panel and the form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "ระบบสต็อก" })).toBeVisible();
  await expect(page.getByLabel("จากคลังกลางถึงจานที่ขาย")).toBeVisible();
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบ" })).toBeVisible();
  // No horizontal page scroll at any width (the ticker is clipped inside its panel).
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("password can be shown and hidden", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("รหัสผ่าน");
  await password.fill("secret-123");
  await expect(password).toHaveAttribute("type", "password");

  await page.getByRole("button", { name: "แสดงอักขระ" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "ซ่อนอักขระ" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "ซ่อนอักขระ" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("secret-123");
});

test("a failed attempt keeps the email, and every retry is really sent", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel("อีเมล");
  await email.fill("mgr.siam@stock.test");
  await page.getByLabel("รหัสผ่าน").fill("wrong-1");
  let posted = page.waitForRequest((r) => r.method() === "POST");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await posted;
  const error = page.getByRole("alert").filter({ hasText: "อีเมล" });
  await expect(error).toHaveText("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  await expect(email).toHaveValue("mgr.siam@stock.test");

  // Second attempt without retyping the email: it must still reach the server.
  await page.getByLabel("รหัสผ่าน").fill("wrong-2");
  posted = page.waitForRequest((r) => r.method() === "POST");
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await posted;
  await expect(error).toHaveText("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  await expect(email).toHaveValue("mgr.siam@stock.test");
});

test.describe("demo sign-in chips (DEMO_LOGIN=1)", () => {
  test.skip(process.env.DEMO_LOGIN !== "1", "demo login is off in this environment");

  test("one click signs in as the chosen role, without typing a password", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "เดโม: เลือกบทบาท" })).toBeVisible();
    await page.getByTestId("demo-mgr.siam@stock.test").click();
    await expect(page.getByTestId("site-current")).toHaveText("สาขาสยาม");

    await page.getByRole("button", { name: "ออกจากระบบ" }).click();
    await page.getByTestId("demo-exec@stock.test").click();
    await expect(page.getByTestId("site-switcher")).toBeVisible();
  });

  test("a failed demo sign-in says so and keeps the return path", async ({ page }) => {
    await page.goto("/login?demo=failed&next=%2Ftransfers");
    await expect(page.getByRole("alert").filter({ hasText: "เดโม" })).toContainText("เข้าสู่ระบบเดโมไม่สำเร็จ");
    await page.getByTestId("demo-warehouse@stock.test").click();
    await expect(page).toHaveURL(/\/transfers$/);
  });
});
