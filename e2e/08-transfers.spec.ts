import { expect as baseExpect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { mock } from "../mock-data";
import { signInAs } from "./helpers";

// First visits compile routes in the dev server, which is slow while other workspaces load the machine.
const expect = baseExpect.configure({ timeout: 15_000 });
// Each test signs in several users and walks the whole flow.
test.describe.configure({ timeout: 180_000 });

const SHOTS = process.env.E2E_SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

const item = (code: string) => mock.master.items.find((i) => i.code === code)!;
const site = (code: string) => mock.master.sites.find((s) => s.code === code)!;
const qty = (n: number, unit: string) => `${n.toLocaleString("en-US")} ${{ g: "ก.", ml: "มล.", pc: "ชิ้น" }[unit]}`;

// The flow test ships and receives real stock on the dev server, which is not clock-frozen and
// whose ledger cannot be rolled back. It uses long-dated rice (CW-RICE-A, FIFO) sent to
// BR-THONGLOR, and afterwards cancels its own movements with reversals (the ledger's only
// correction), so every lot is back to its seeded balance and the new branch lots are empty
// (hidden on the stock screen). Its documents stay, tagged with the project name.
const tag = (project: string) => `E2E-08-${project.toUpperCase()}`;

async function reverseTransfersOf(project: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      const moves = await tx<{ id: string; lot_id: string; qty: string; source_id: string }[]>`
        select m.id, m.lot_id, m.qty, m.source_id
          from public.stock_movements m
          join public.transfers t on t.code = m.source_id
          join public.replenishment_requests r on r.id = t.request_id
         where m.source_type = 'transfer' and r.note like ${"%" + tag(project) + "%"}
           and not exists (select 1 from public.stock_movements x where x.reverses_id = m.id)
         order by (m.movement_type = 'transfer_in') desc, m.id`;
      for (const m of moves) {
        await tx`select app.post_movement(${m.lot_id}::uuid, 'reversal', ${-Number(m.qty)}, 'e2e_cleanup',
                                           ${m.source_id}, 'e2e cleanup', ${m.id}::bigint, 'e2e-cleanup')`;
      }
    });
  } finally {
    await sql.end();
  }
}
test.afterAll(async ({}, testInfo) => reverseTransfersOf(testInfo.project.name));

async function as(browser: Browser, user: string) {
  const context = await browser.newContext({ viewport: test.info().project.use.viewport ?? undefined });
  const page = await context.newPage();
  // The first sign-in compiles the home page, which can outlast the helper's 5 s wait under load.
  await signInAs(page, user).catch(() =>
    expect(page.getByRole("button", { name: "ออกจากระบบ" })).toBeVisible({ timeout: 45_000 }),
  );
  return page;
}

test("08: each branch sees only its own requests; the warehouse pick list follows lot policy and skips expired lots", async ({
  browser,
}) => {
  const siam = await as(browser, "U-MGR-SIAM");
  await siam.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "เติมสาขา" }).click();
  await expect(siam.getByRole("heading", { level: 1, name: "เติมสาขา" })).toBeVisible();
  await expect(siam.getByRole("table", { name: "รอจัดของและส่ง" }).getByTestId("request-RQ-2609-002")).toBeVisible();
  await expect(siam.getByTestId("request-RQ-2609-001")).toHaveCount(0);
  await expect(siam.getByRole("link", { name: "สร้างคำขอเติม" })).toBeVisible();
  await siam.context().close();

  const ari = await as(browser, "U-MGR-ARI");
  await ari.goto("/transfers");
  await expect(ari.getByRole("table", { name: "รออนุมัติ" }).getByTestId("request-RQ-2609-001")).toContainText(
    site("BR-ARI").name_th,
  );
  await expect(ari.getByTestId("request-RQ-2609-002")).toHaveCount(0);
  await ari.context().close();

  // Branch staff receive but do not request.
  const staff = await as(browser, "U-STAFF-SIAM");
  await staff.goto("/transfers");
  await expect(staff.getByRole("link", { name: "สร้างคำขอเติม" })).toHaveCount(0);
  expect((await staff.goto("/transfers/requests/new"))?.status()).toBe(404);
  await staff.context().close();

  // The warehouse sees both branches' requests and the lots RQ-2609-002 would take.
  const wh = await as(browser, "U-WH");
  await wh.goto("/transfers");
  await expect(wh.getByTestId("request-RQ-2609-001")).toContainText(site("BR-ARI").name_th);
  await expect(wh.getByTestId("request-RQ-2609-002")).toContainText(site("BR-SIAM").name_th);
  await noSideScroll(wh);
  await shot(wh, "08-transfers-queue");
  await wh.getByRole("link", { name: "RQ-2609-002" }).click();
  await expect(wh.getByRole("heading", { level: 1, name: "RQ-2609-002" })).toBeVisible();
  const picks = wh.getByRole("table", { name: "ล็อตที่จะจัด" });
  // FEFO: coconut B expires first although received later. Expired CW-BASIL-A is never listed.
  await expect(picks.getByTestId("pick-CW-COCONUT-B")).toContainText(qty(5000, "ml"));
  await expect(picks.getByTestId("pick-CW-COCONUT-A")).toHaveCount(0);
  await expect(picks.getByTestId("pick-CW-BASIL-A")).toHaveCount(0);
  // FIFO: the older rice lot first.
  await expect(picks.getByTestId(/^pick-CW-RICE-/).first()).toHaveAttribute("data-testid", "pick-CW-RICE-A");
  await expect(wh.getByRole("form", { name: "ยืนยันส่ง" })).toBeVisible();
  await noSideScroll(wh);
  await shot(wh, "08-request-pick-list");
  await wh.context().close();
});

test("08: request → approve → ship with lot picks → receive short → discrepancy investigated", async ({ browser }) => {
  const t = tag(test.info().project.name);
  const rice = item("JASMINE-RICE");
  const shipQty = 20000;
  const gotQty = 19000;

  // The branch asks for 20 kg of rice, entered in kg.
  const mgr = await as(browser, "U-MGR-THONGLOR");
  await mgr.goto("/transfers");
  await mgr.getByRole("link", { name: "สร้างคำขอเติม" }).click();
  const form = mgr.getByRole("form", { name: "สร้างคำขอเติม" });
  const line = form.getByTestId("request-line-1");
  await line.getByLabel("วัตถุดิบ รายการที่ 1").selectOption({ label: `${rice.name_th} (${rice.code})` });
  await expect(line.getByLabel("หน่วย รายการที่ 1")).toHaveValue("kg");
  await line.getByLabel("จำนวน รายการที่ 1").fill(String(shipQty / 1000));
  await expect(line.getByTestId("line-base")).toHaveText(`= ${qty(shipQty, "g")}`);
  await form.getByLabel("หมายเหตุถึงคลังกลาง (ถ้ามี)").fill(`ข้าวหมด ${t}`);
  await noSideScroll(mgr);
  await shot(mgr, "08-request-new");
  await form.getByRole("button", { name: "ส่งคำขอเติม" }).click();
  await expect(mgr.getByText("ส่งคำขอเติมถึงคลังกลางแล้ว")).toBeVisible();
  const heading = mgr.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/^RQ-\d{4}-\d{3}$/);
  const code = (await heading.textContent())!;
  const requestUrl = mgr.url();
  await expect(mgr.getByTestId(`request-line-${rice.code}`)).toContainText(qty(shipQty, "g"));
  await expect(mgr.getByText("รอคลังกลางอนุมัติ")).toBeVisible();

  // The warehouse sees it waiting, with the lot it would pick, approves and ships it.
  const wh = await as(browser, "U-WH");
  await wh.goto("/transfers");
  await wh.getByRole("table", { name: "รออนุมัติ" }).getByRole("link", { name: code }).click();
  await expect(wh.getByRole("heading", { level: 1, name: code })).toBeVisible();
  const pick = wh.getByRole("table", { name: "ล็อตที่จะจัด" }).getByTestId("pick-CW-RICE-A");
  await expect(pick).toContainText(qty(shipQty, "g"));
  await expect(pick).toContainText("CW-DRY");
  await wh.getByRole("form", { name: "อนุมัติคำขอ" }).getByRole("button", { name: "อนุมัติคำขอ" }).click();
  await expect(wh.getByText("อนุมัติคำขอแล้ว")).toBeVisible();
  await wh.getByRole("form", { name: "ยืนยันส่ง" }).getByRole("button", { name: "ยืนยันส่ง" }).click();
  await expect(wh.getByRole("heading", { level: 1 })).toHaveText(/^ใบโอน TR-\d{4}-\d{3}$/);
  const transfer = (await wh.getByRole("heading", { level: 1 }).textContent())!.replace("ใบโอน ", "");
  const shipmentUrl = wh.url();
  await expect(wh.getByText("ยืนยันส่งแล้ว")).toBeVisible();
  await expect(wh.getByTestId("shipped-lot-CW-RICE-A")).toContainText(qty(shipQty, "g"));
  await expect(wh.getByTestId(`shipment-line-${rice.code}`).getByTestId("line-received")).toHaveText("รอรับ");
  await noSideScroll(wh);
  await shot(wh, "08-shipment-in-transit");

  // The branch sees it in transit and confirms 19 of the 20 kg; a shortfall needs a reason.
  await mgr.goto("/transfers");
  await mgr.getByRole("table", { name: "ระหว่างขนส่ง" }).getByRole("link", { name: transfer }).click();
  await expect(mgr.getByRole("heading", { level: 1, name: `ใบโอน ${transfer}` })).toBeVisible();
  const receive = mgr.getByRole("form", { name: "ยืนยันรับของ" });
  await receive.getByLabel(`รับจริง ${rice.name_th} (ก.)`).fill(String(gotQty));
  await noSideScroll(mgr);
  await shot(mgr, "08-receive");
  await receive.getByRole("button", { name: "ยืนยันรับของ" }).click();
  await expect(receive.getByRole("alert")).toContainText("รับไม่ครบ กรุณาระบุสาเหตุ");
  await receive.getByLabel(`หมายเหตุ ${rice.name_th}`).fill("กระสอบขาด 1 ใบ");
  await receive.getByRole("button", { name: "ยืนยันรับของ" }).click();
  await expect(mgr.getByText("บันทึกรับของแล้ว")).toBeVisible();
  const received = mgr.getByTestId(`shipment-line-${rice.code}`);
  await expect(received.getByTestId("line-received")).toHaveText(qty(gotQty, "g"));
  await expect(received).toContainText(`ส่วนต่าง · รอสอบสวน ${qty(shipQty - gotQty, "g")}`);
  await expect(received.getByRole("link", { name: `${transfer}-CW-RICE-A` })).toBeVisible();
  await expect(mgr.getByRole("form", { name: "ยืนยันรับของ" })).toHaveCount(0);
  await noSideScroll(mgr);
  await shot(mgr, "08-shipment-received");

  // The branch's stock holds exactly what arrived.
  await mgr.goto(`/stock?q=${transfer}`);
  await expect(mgr.getByTestId(`lot-${transfer}-CW-RICE-A`)).toContainText(qty(gotQty, "g"));

  // The discrepancy list shows the missing kilo until the warehouse records its finding.
  await wh.goto("/transfers/discrepancies");
  const row = wh.getByRole("table", { name: "ส่วนต่างรอสอบสวน" }).getByTestId(`discrepancy-${transfer}-${rice.code}`);
  await expect(row.getByTestId("discrepancy-qty")).toHaveText(qty(shipQty - gotQty, "g"));
  await expect(row).toContainText("กระสอบขาด 1 ใบ");
  await expect(row).toContainText(site("BR-THONGLOR").name_th);
  await noSideScroll(wh);
  await shot(wh, "08-discrepancies");
  await row.getByLabel("ผลการสอบสวน").fill("กระสอบตกหล่นที่คลัง พบแล้ว 1 ใบ");
  await row.getByRole("button", { name: "ปิดการสอบสวน" }).click();
  await expect(
    wh.getByRole("table", { name: "ส่วนต่างที่ปิดแล้ว" }).getByTestId(`discrepancy-${transfer}-${rice.code}`),
  ).toContainText("ปิดการสอบสวนแล้ว");

  // The request page links the shipment and keeps the history.
  await mgr.goto(requestUrl);
  await expect(mgr.getByRole("link", { name: `ดูใบโอน ${transfer}` })).toBeVisible();
  await wh.goto(shipmentUrl);
  await expect(wh.getByText("ปิดการสอบสวนแล้ว").first()).toBeVisible();

  await mgr.context().close();
  await wh.context().close();
  // Put the stock back straight away so other specs see the seeded balances.
  await reverseTransfersOf(test.info().project.name);
});
