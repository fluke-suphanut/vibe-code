import { expect, type Page } from "@playwright/test";
import { mock } from "../mock-data";

/** Sign in through the login form as a mock-data user code, e.g. "U-MGR-SIAM". */
export async function signInAs(page: Page, userCode: string) {
  const user = mock.master.users.find((u) => u.code === userCode);
  if (!user) throw new Error(`unknown mock user ${userCode}`);
  await page.goto("/login");
  await page.getByLabel("อีเมล").fill(user.email);
  await page.getByLabel("รหัสผ่าน").fill(process.env.SEED_USER_PASSWORD!);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByRole("button", { name: "ออกจากระบบ" })).toBeVisible();
}
