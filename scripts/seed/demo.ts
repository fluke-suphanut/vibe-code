// `pnpm db:seed:demo`: replay a few days of realistic activity on top of the baseline so every
// screen has something to show in a product demo. Run it after `pnpm db:reset`; it is not a
// seed module, so `pnpm db:seed` (and every test) never sees it.
//
// Every step calls the real domain command as a mock user under RLS with the clock set to the
// step's time (the same `set local role authenticated` + `request.jwt.claims` + `app.now` the
// test harness uses), so lots, lot picks and the ledger are exactly what the system writes.
// Steps run in time order, 2026-09-20 07:00 (opening balance) … 2026-09-24 10:00 (mock now).
//
// Rerunning is a no-op: stock-moving commands and request submission replay their `DEMO-`
// idempotency keys; commands without a key (PO workflow, request approval, settings edits) are
// skipped when the database already shows the step was done.
//
// Left alone on purpose, because docs/demo.md performs them live: PO-2609-002, RQ-2609-001,
// RQ-2609-002 and lot ARI-SPROUT-A. Central stock stays high enough that shipping RQ-2609-002
// still picks CW-COCONUT-B, CW-RICE-A + B and skips the expired CW-BASIL-A.
import { config } from "dotenv";
import postgres from "postgres";
import { pathToFileURL } from "node:url";
import { MOCK_NOW, mock, mockUserId } from "../../mock-data";
import { requireEnv } from "./context";

type Tx = postgres.TransactionSql;
/** Runs `fn` in its own transaction (the script) or savepoint (a test's rolled-back scenario). */
export type Runner = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

/** A Bangkok wall-clock time in the demo week: bkk("09-21 14:30"). */
const bkk = (monthDayTime: string) => `2026-${monthDayTime.replace(" ", "T")}:00+07:00`;

// ---------------------------------------------------------------------------
// What happened (declarative). Quantities are base units (g / ml / pc) unless a unit is given.
// ---------------------------------------------------------------------------

type PoLine = { item: string; qty: number; unit: string; price?: number };
type DemoPo = {
  key: string;
  supplier: string;
  reason: string;
  expected_on?: string;
  lines: PoLine[];
  created: string;
  submitted?: string;
  approved?: { at: string; note?: string };
  rejected?: { at: string; reason: string };
  sent?: string;
};

const PURCHASE_ORDERS: DemoPo[] = [
  {
    key: "DEMO-PO-CHICKEN",
    supplier: "SUP-MEAT",
    reason: "อกไก่สำหรับเมนูข้าวมันไก่ทอดที่เริ่มขายสัปดาห์นี้",
    expected_on: "2026-09-22",
    lines: [{ item: "CHICKEN-BREAST", qty: 20, unit: "kg" }],
    created: bkk("09-20 09:00"),
    submitted: bkk("09-20 09:05"),
    approved: { at: bkk("09-20 10:40"), note: "ราคาตามสัญญา" },
    sent: bkk("09-20 11:15"),
  },
  {
    key: "DEMO-PO-SAUCES",
    supplier: "SUP-DRY",
    reason: "เติมน้ำปลาและน้ำตาลปี๊บรอบเดือน",
    expected_on: "2026-09-25",
    lines: [
      { item: "FISH-SAUCE", qty: 2, unit: "ลัง 12 ขวด" },
      { item: "PALM-SUGAR", qty: 10, unit: "ถุง 1 กก." },
    ],
    created: bkk("09-21 10:00"),
    submitted: bkk("09-21 10:10"),
    approved: { at: bkk("09-21 13:30") },
  },
  {
    key: "DEMO-PO-HERBS",
    supplier: "SUP-VEG",
    reason: "สมุนไพรต้มยำสำหรับโปรโมชันปลายเดือน",
    expected_on: "2026-09-23",
    lines: [
      { item: "LEMONGRASS", qty: 3, unit: "kg" },
      { item: "GALANGAL", qty: 2, unit: "kg" },
      { item: "KAFFIR-LIME-LEAF", qty: 1, unit: "kg" },
      { item: "LIME", qty: 2, unit: "ถุง 100 ลูก" },
    ],
    created: bkk("09-22 08:30"),
    submitted: bkk("09-22 08:40"),
    approved: { at: bkk("09-22 10:15"), note: "ด่วน ของต้องเข้าก่อนโปรโมชัน" },
    sent: bkk("09-22 10:45"),
  },
  {
    key: "DEMO-PO-SQUID",
    supplier: "SUP-SEAFOOD",
    reason: "ปลาหมึกสำหรับเมนูยำทะเล",
    lines: [{ item: "SQUID", qty: 4, unit: "กล่อง 2 กก.", price: 480 }],
    created: bkk("09-22 14:00"),
    submitted: bkk("09-22 14:05"),
    rejected: { at: bkk("09-22 16:20"), reason: "ราคาสูงกว่าที่ตกลงไว้ 420 บาท/กล่อง ขอให้ต่อรองกับผู้ขายก่อน" },
  },
  {
    key: "DEMO-PO-RICE-OIL",
    supplier: "SUP-DRY",
    reason: "ข้าวสารและน้ำมันพืชรอบสัปดาห์",
    expected_on: "2026-09-27",
    lines: [
      { item: "JASMINE-RICE", qty: 4, unit: "กระสอบ 15 กก." },
      { item: "VEG-OIL", qty: 1, unit: "แกลลอน 18 ลิตร" },
    ],
    created: bkk("09-24 08:45"),
    submitted: bkk("09-24 09:00"),
  },
];

/** Baseline POs moved on by the demo (never PO-2609-002: docs/demo.md approves it live). */
const BASELINE_PO_APPROVALS = [{ code: "PO-2609-004", at: bkk("09-23 17:30"), note: "อนุมัติสำหรับโปรโมชันต้มยำ" }];

type DemoRequest = {
  key: string;
  site: string;
  by: string;
  at: string;
  note?: string;
  lines: Record<string, number>;
  approved?: { at: string; qty?: Record<string, number>; note?: string };
  rejected?: { at: string; reason: string };
  shipped?: string;
  received?: { at: string; by: string; short?: Record<string, [qty: number, note: string]> };
  resolved?: { at: string; item: string; resolution: string };
};

// Approved, shipped and received by the warehouse (U-WH) unless noted. Central stock after the
// demo stays well above what RQ-2609-001/002 need.
const REQUESTS: DemoRequest[] = [
  {
    key: "DEMO-RQ-SIAM-0920",
    site: "BR-SIAM",
    by: "U-MGR-SIAM",
    at: bkk("09-20 08:00"),
    note: "ของสดรอบเช้า",
    lines: { "CHICKEN-BREAST": 2000, "BEAN-SPROUT": 1000, TOFU: 1000, "STRAW-MUSHROOM": 500 },
    approved: { at: bkk("09-20 08:30") },
    shipped: bkk("09-20 10:00"),
    received: { at: bkk("09-20 11:30"), by: "U-STAFF-SIAM" },
  },
  {
    key: "DEMO-RQ-ARI-0920",
    site: "BR-ARI",
    by: "U-MGR-ARI",
    at: bkk("09-20 09:00"),
    lines: { EGG: 60, "JASMINE-RICE": 5000, "HOLY-BASIL": 300, "VEG-OIL": 2000 },
    approved: { at: bkk("09-20 09:40") },
    shipped: bkk("09-20 13:00"),
    received: {
      at: bkk("09-20 15:30"),
      by: "U-MGR-ARI",
      short: { "HOLY-BASIL": [280, "ชั่งได้ 280 ก. ขาด 20 ก. ใบช้ำติดก้นลัง"] },
    },
  },
  {
    key: "DEMO-RQ-THONGLOR-0921",
    site: "BR-THONGLOR",
    by: "U-MGR-THONGLOR",
    at: bkk("09-21 07:30"),
    note: "เตรียมของต้มยำสุดสัปดาห์",
    lines: { SHRIMP: 1500, LIME: 60, "KAFFIR-LIME-LEAF": 100, "COCONUT-MILK": 2000, "STRAW-MUSHROOM": 500 },
    approved: {
      at: bkk("09-21 08:15"),
      qty: { "COCONUT-MILK": 1000 },
      note: "กะทิส่งให้ก่อน 1 ลิตร ที่เหลือสำรองไว้ให้สาขาสยาม",
    },
    shipped: bkk("09-21 10:00"),
    received: { at: bkk("09-21 12:45"), by: "U-MGR-THONGLOR" },
  },
  {
    key: "DEMO-RQ-SIAM-0921",
    site: "BR-SIAM",
    by: "U-MGR-SIAM",
    at: bkk("09-21 11:00"),
    note: "กุ้งสำหรับงานเลี้ยงบริษัทวันเสาร์",
    lines: { SHRIMP: 5000 },
    rejected: {
      at: bkk("09-21 11:40"),
      reason: "กุ้งสำรองไว้สำหรับโปรโมชันต้มยำ ขอให้ลดเหลือไม่เกิน 2 กก. แล้วส่งคำขอใหม่",
    },
  },
  {
    key: "DEMO-RQ-SIAM-0922",
    site: "BR-SIAM",
    by: "U-MGR-SIAM",
    at: bkk("09-22 08:00"),
    lines: { "PORK-MINCED": 3000, EGG: 60, GARLIC: 500, "BIRD-CHILI": 200 },
    approved: { at: bkk("09-22 08:45") },
    shipped: bkk("09-22 10:30"),
    received: {
      at: bkk("09-22 13:00"),
      by: "U-MGR-SIAM",
      short: { EGG: [58, "ไข่แตก 2 ฟองระหว่างขนส่ง"] },
    },
  },
  {
    key: "DEMO-RQ-ARI-0922",
    site: "BR-ARI",
    by: "U-MGR-ARI",
    at: bkk("09-22 10:00"),
    lines: { "PORK-MINCED": 2000, "FISH-SAUCE": 1400, "OYSTER-SAUCE": 1200, "PALM-SUGAR": 500 },
    approved: { at: bkk("09-22 11:00") },
    shipped: bkk("09-22 13:30"),
    received: {
      at: bkk("09-22 16:00"),
      by: "U-MGR-ARI",
      short: { "PORK-MINCED": [1950, "ชั่งซ้ำแล้วได้ 1.95 กก."] },
    },
    resolved: {
      at: bkk("09-23 10:30"),
      item: "PORK-MINCED",
      resolution: "ตรวจแล้วเป็นน้ำหนักน้ำแข็งที่ละลายระหว่างขนส่ง รับเป็นส่วนต่างปกติ",
    },
  },
  {
    key: "DEMO-RQ-THONGLOR-0923",
    site: "BR-THONGLOR",
    by: "U-MGR-THONGLOR",
    at: bkk("09-23 08:00"),
    lines: { "PORK-MINCED": 1500, LEMONGRASS: 300, GALANGAL: 300, "BIRD-CHILI": 200, "NAM-PRIK-PAO": 450 },
    approved: { at: bkk("09-23 09:00") },
    shipped: bkk("09-23 13:00"),
    received: { at: bkk("09-23 16:30"), by: "U-MGR-THONGLOR" },
  },
  {
    key: "DEMO-RQ-SIAM-0923",
    site: "BR-SIAM",
    by: "U-MGR-SIAM",
    at: bkk("09-23 15:00"),
    note: "ของแห้งรอบสัปดาห์",
    lines: { "RICE-NOODLE": 3000, SHRIMP: 1000, TAMARIND: 500, PEANUT: 300 },
    approved: { at: bkk("09-23 16:00") },
    shipped: bkk("09-24 08:00"), // in transit
  },
  {
    key: "DEMO-RQ-ARI-0924",
    site: "BR-ARI",
    by: "U-MGR-ARI",
    at: bkk("09-24 07:00"),
    lines: { "BIRD-CHILI": 150, GARLIC: 400, "JASMINE-RICE": 3000 },
    approved: { at: bkk("09-24 07:30") },
    shipped: bkk("09-24 09:00"), // in transit
  },
  {
    key: "DEMO-RQ-THONGLOR-0924",
    site: "BR-THONGLOR",
    by: "U-MGR-THONGLOR",
    at: bkk("09-24 09:30"),
    note: "ปลาหมึกสำหรับเมนูใหม่",
    lines: { SQUID: 1000, "FISH-SAUCE": 700, LIME: 40 }, // awaiting approval
  },
];

type WasteType = "expired" | "damaged" | "spoiled" | "prep_loss";
type DemoWaste = {
  key: string;
  at: string;
  by: string;
  /** A lot code, or the branch lot a demo transfer created from a central lot. */
  lot: string | { request: string; from: string };
  qty: number;
  type: WasteType;
  reason: string;
};

const WASTE: DemoWaste[] = [
  {
    key: "DEMO-W-0920-SIAM-SPROUT",
    at: bkk("09-20 12:30"),
    by: "U-STAFF-SIAM",
    lot: "SIAM-SPROUT-A",
    qty: 100,
    type: "prep_loss",
    reason: "เด็ดรากถั่วงอกก่อนใช้",
  },
  {
    key: "DEMO-W-0920-CW-TOFU",
    at: bkk("09-20 16:00"),
    by: "U-WH",
    lot: "CW-TOFU-A",
    qty: 500,
    type: "damaged",
    reason: "กล่องเต้าหู้แตกระหว่างจัดเรียงในห้องเย็น",
  },
  {
    key: "DEMO-W-0921-CW-CHIVES",
    at: bkk("09-21 15:00"),
    by: "U-WH",
    lot: "CW-CHIVES-A",
    qty: 300,
    type: "spoiled",
    reason: "กุยช่ายเหลืองและเน่าบางส่วน",
  },
  {
    key: "DEMO-W-0921-THONGLOR-MUSHROOM",
    at: bkk("09-21 21:00"),
    by: "U-MGR-THONGLOR",
    lot: "THONGLOR-MUSHROOM-A",
    qty: 150,
    type: "spoiled",
    reason: "เห็ดฟางเริ่มดำ คัดทิ้งตอนปิดร้าน",
  },
  {
    key: "DEMO-W-0921-SIAM-PORK",
    at: bkk("09-21 21:30"),
    by: "U-MGR-SIAM",
    lot: "SIAM-PORK-A",
    qty: 120,
    type: "prep_loss",
    reason: "เศษมันจากการตัดแต่ง",
  },
  {
    key: "DEMO-W-0922-SIAM-TOFU",
    at: bkk("09-22 14:00"),
    by: "U-STAFF-SIAM",
    lot: "SIAM-TOFU-A",
    qty: 100,
    type: "damaged",
    reason: "ถุงเต้าหู้รั่ว",
  },
  {
    key: "DEMO-W-0922-ARI-BASIL",
    at: bkk("09-22 21:30"),
    by: "U-MGR-ARI",
    lot: "ARI-BASIL-A",
    qty: 80,
    type: "spoiled",
    reason: "ใบกะเพราดำ ใช้ไม่ได้",
  },
  {
    key: "DEMO-W-0923-CW-MUSHROOM",
    at: bkk("09-23 08:00"),
    by: "U-WH",
    lot: "CW-MUSHROOM-A",
    qty: 2000,
    type: "expired",
    reason: "เห็ดฟางหมดอายุ 22 ก.ย. ตัดทิ้งทั้งล็อต",
  },
  {
    key: "DEMO-W-0923-SIAM-SPROUT",
    at: bkk("09-23 08:30"),
    by: "U-MGR-SIAM",
    lot: { request: "DEMO-RQ-SIAM-0920", from: "CW-SPROUT-A" },
    qty: 600,
    type: "expired",
    reason: "ถั่วงอกที่รับโอนหมดอายุ 22 ก.ย.",
  },
  {
    key: "DEMO-W-0923-CW-EGG",
    at: bkk("09-23 10:00"),
    by: "U-WH",
    lot: "CW-EGG-A",
    qty: 12,
    type: "damaged",
    reason: "ไข่แตกในแผงระหว่างย้ายชั้น",
  },
  {
    key: "DEMO-W-0923-THONGLOR-LIME",
    at: bkk("09-23 21:00"),
    by: "U-MGR-THONGLOR",
    lot: "THONGLOR-LIME-A",
    qty: 5,
    type: "damaged",
    reason: "มะนาวช้ำ",
  },
  {
    key: "DEMO-W-0924-CW-CHIVES",
    at: bkk("09-24 07:30"),
    by: "U-WH",
    lot: "CW-CHIVES-A",
    qty: 1200,
    type: "expired",
    reason: "กุยช่ายหมดอายุ 23 ก.ย. ตัดทิ้งส่วนที่เหลือ",
  },
  {
    key: "DEMO-W-0924-ARI-CHILI",
    at: bkk("09-24 08:00"),
    by: "U-MGR-ARI",
    lot: "ARI-CHILI-A",
    qty: 40,
    type: "spoiled",
    reason: "พริกขึ้นรา",
  },
  {
    key: "DEMO-W-0924-SIAM-MUSHROOM",
    at: bkk("09-24 09:00"),
    by: "U-STAFF-SIAM",
    lot: "SIAM-MUSHROOM-A",
    qty: 60,
    type: "prep_loss",
    reason: "ตัดโคนเห็ดฟาง",
  },
  {
    key: "DEMO-W-0924-THONGLOR-PORK",
    at: bkk("09-24 09:30"),
    by: "U-MGR-THONGLOR",
    lot: "THONGLOR-PORK-A",
    qty: 100,
    type: "spoiled",
    reason: "หมูสับมีกลิ่น ทิ้งตามมาตรฐานร้าน",
  },
];

type DemoSetting =
  | { at: string; kind: "location"; code: string; name_th: string; reason: string }
  | { at: string; kind: "user_access"; user: string; sites: string[]; reason: string };

// Edits by U-ADMIN. Demo-login accounts keep their roles; only U-STAFF-SIAM's sites change and
// change back, so the history page shows before/after without altering any demo walkthrough.
const SETTINGS: DemoSetting[] = [
  {
    at: bkk("09-20 10:00"),
    kind: "location",
    code: "CW-DRY",
    name_th: "คลังของแห้ง ชั้น A–D",
    reason: "ติดป้ายชั้นวางใหม่ ให้ชื่อตรงกับหน้างาน",
  },
  {
    at: bkk("09-21 09:00"),
    kind: "user_access",
    user: "U-STAFF-SIAM",
    sites: ["BR-SIAM", "BR-ARI"],
    reason: "ยืมตัวช่วยสาขาอารีย์ช่วงผู้จัดการลา 21–23 ก.ย.",
  },
  {
    at: bkk("09-22 11:00"),
    kind: "location",
    code: "THONGLOR-FRIDGE",
    name_th: "ตู้เย็นครัว (ตู้ใหม่ 2 ประตู)",
    reason: "เปลี่ยนตู้เย็นครัวใหม่",
  },
  {
    at: bkk("09-23 18:00"),
    kind: "user_access",
    user: "U-STAFF-SIAM",
    sites: ["BR-SIAM"],
    reason: "ครบกำหนดช่วยงานสาขาอารีย์",
  },
];

// ---------------------------------------------------------------------------
// Steps: one command as one user at one time
// ---------------------------------------------------------------------------

type Kind =
  | "po_created"
  | "po_submitted"
  | "po_approved"
  | "po_rejected"
  | "po_sent"
  | "request_submitted"
  | "request_approved"
  | "request_rejected"
  | "transfer_shipped"
  | "transfer_received"
  | "discrepancy_resolved"
  | "waste_recorded"
  | "setting_edited";

type Ids = Record<"sites" | "locations" | "items" | "suppliers", Map<string, string>>;
/** Master-data ids by code, and request ids / transfers produced by earlier steps, keyed by demo key. */
type State = { ids: Ids; request: Map<string, string>; transfer: Map<string, { id: string; code: string }> };

type Step = {
  at: string;
  as: string;
  kind: Kind;
  label: string;
  /** Runs as superuser before the command; true when the step is already done. */
  done?: (tx: Tx, st: State) => Promise<boolean>;
  /** Runs as `as` under RLS at `at`; returns false when a keyed command replayed as duplicate. */
  run: (tx: Tx, st: State) => Promise<boolean>;
};

const id = (map: Map<string, string>, code: string) => {
  const v = map.get(code);
  if (!v) throw new Error(`unknown code ${code}`);
  return v;
};
const pgArray = (values: string[]) => `{${values.join(",")}}`;

/** Call a command that returns {"result": "ok" | "duplicate", ...}. */
async function keyed(query: Promise<postgres.Row[]>): Promise<Record<string, unknown>> {
  const [row] = await query;
  return row.r as Record<string, unknown>;
}

const poStatus = async (tx: Tx, where: { reason?: string; code?: string }) => {
  const rows = where.code
    ? await tx`select id, status from public.purchase_orders where code = ${where.code}`
    : await tx`select id, status from public.purchase_orders where reason = ${where.reason!}`;
  return rows[0] as { id: string; status: string } | undefined;
};
const requestStatus = async (tx: Tx, requestId: string | undefined) => {
  if (!requestId) return undefined;
  const [row] = await tx`select status from public.replenishment_requests where id = ${requestId}`;
  return row?.status as string | undefined;
};

function purchaseOrderSteps(po: DemoPo): Step[] {
  const steps: Step[] = [];
  const current = (tx: Tx) => poStatus(tx, { reason: po.reason });
  const transition = (
    at: string,
    as: string,
    kind: Kind,
    from: string,
    call: (tx: Tx, poId: string) => Promise<unknown>,
  ) =>
    steps.push({
      at,
      as,
      kind,
      label: `${po.key} ${kind}`,
      done: async (tx) => (await current(tx))?.status !== from,
      run: async (tx) => {
        await call(tx, (await current(tx))!.id);
        return true;
      },
    });

  steps.push({
    at: po.created,
    as: "U-PURCH",
    kind: "po_created",
    label: `${po.key} (${po.supplier})`,
    done: async (tx) => Boolean(await current(tx)),
    run: async (tx, st) => {
      const lines = po.lines.map((l) => ({
        item_id: id(st.ids.items, l.item),
        qty: l.qty,
        purchase_unit: l.unit,
        unit_price_thb: l.price ?? null,
      }));
      await tx`select public.save_po(null, ${id(st.ids.sites, "CW")}::uuid, ${id(st.ids.suppliers, po.supplier)}::uuid,
                 ${po.reason}, ${po.expected_on ?? null}::date, ${tx.json(lines)}::jsonb)`;
      return true;
    },
  });
  if (po.submitted)
    transition(po.submitted, "U-PURCH", "po_submitted", "draft", (tx, p) => tx`select public.submit_po(${p})`);
  if (po.approved) {
    const { at, note } = po.approved;
    transition(
      at,
      "U-APPROVER",
      "po_approved",
      "pending_approval",
      (tx, p) => tx`select public.approve_po(${p}, ${note ?? null})`,
    );
  }
  if (po.rejected) {
    const { at, reason } = po.rejected;
    transition(
      at,
      "U-APPROVER",
      "po_rejected",
      "pending_approval",
      (tx, p) => tx`select public.reject_po(${p}, ${reason})`,
    );
  }
  if (po.sent) transition(po.sent, "U-PURCH", "po_sent", "approved", (tx, p) => tx`select public.send_po(${p})`);
  return steps;
}

function baselinePoSteps(): Step[] {
  return BASELINE_PO_APPROVALS.map(({ code, at, note }) => ({
    at,
    as: "U-APPROVER",
    kind: "po_approved" as const,
    label: code,
    done: async (tx) => (await poStatus(tx, { code }))?.status !== "pending_approval",
    run: async (tx) => {
      await tx`select public.approve_po(${(await poStatus(tx, { code }))!.id}, ${note})`;
      return true;
    },
  }));
}

function requestSteps(rq: DemoRequest): Step[] {
  const steps: Step[] = [];
  const shipKey = `${rq.key}-SHIP`;

  steps.push({
    at: rq.at,
    as: rq.by,
    kind: "request_submitted",
    label: `${rq.key} (${Object.keys(rq.lines).length} items)`,
    run: async (tx, st) => {
      const lines = Object.entries(rq.lines).map(([item, qty]) => ({ item_id: id(st.ids.items, item), qty }));
      const r = await keyed(tx`select public.submit_replenishment_request(
          ${id(st.ids.sites, rq.site)}::uuid, ${tx.json(lines)}::jsonb, ${rq.note ?? null}, null, ${rq.key}) as r`);
      st.request.set(rq.key, r.request_id as string);
      return r.result === "ok";
    },
  });
  if (rq.approved) {
    const { at, qty, note } = rq.approved;
    steps.push({
      at,
      as: "U-WH",
      kind: "request_approved",
      label: rq.key,
      done: async (tx, st) => (await requestStatus(tx, st.request.get(rq.key))) !== "submitted",
      run: async (tx, st) => {
        const lines = qty
          ? Object.entries(qty).map(([item, q]) => ({ item_id: id(st.ids.items, item), qty_approved: q }))
          : null;
        await tx`select public.approve_replenishment_request(${st.request.get(rq.key)!}::uuid,
                   ${lines ? tx.json(lines) : null}::jsonb, ${note ?? null})`;
        return true;
      },
    });
  }
  if (rq.rejected) {
    const { at, reason } = rq.rejected;
    steps.push({
      at,
      as: "U-WH",
      kind: "request_rejected",
      label: rq.key,
      done: async (tx, st) => (await requestStatus(tx, st.request.get(rq.key))) !== "submitted",
      run: async (tx, st) => {
        await tx`select public.reject_replenishment_request(${st.request.get(rq.key)!}::uuid, ${reason})`;
        return true;
      },
    });
  }
  if (rq.shipped) {
    steps.push({
      at: rq.shipped,
      as: "U-WH",
      kind: "transfer_shipped",
      label: rq.key,
      run: async (tx, st) => {
        const r = await keyed(tx`select public.ship_transfer(${st.request.get(rq.key)!}::uuid, ${shipKey}) as r`);
        st.transfer.set(rq.key, { id: r.transfer_id as string, code: r.transfer_code as string });
        return r.result === "ok";
      },
    });
  }
  if (rq.received) {
    const { at, by, short = {} } = rq.received;
    steps.push({
      at,
      as: by,
      kind: "transfer_received",
      label: rq.key,
      run: async (tx, st) => {
        const lines = Object.entries(rq.approved?.qty ? { ...rq.lines, ...rq.approved.qty } : rq.lines).map(
          ([item, qty]) => {
            const [received, note] = short[item] ?? [qty];
            return { item_id: id(st.ids.items, item), qty_received: received, ...(note ? { note } : {}) };
          },
        );
        const r = await keyed(tx`select public.receive_transfer(${st.transfer.get(rq.key)!.id}::uuid,
                                     ${tx.json(lines)}::jsonb, ${`${rq.key}-RECEIVE`}) as r`);
        return r.result === "ok";
      },
    });
  }
  if (rq.resolved) {
    const { at, item, resolution } = rq.resolved;
    const discrepancy = async (tx: Tx, st: State) => {
      const [row] = await tx`select id, status from public.transfer_discrepancies
                              where transfer_id = ${st.transfer.get(rq.key)!.id} and item_id = ${id(st.ids.items, item)}`;
      return row as { id: string; status: string };
    };
    steps.push({
      at,
      as: "U-WH",
      kind: "discrepancy_resolved",
      label: `${rq.key} ${item}`,
      done: async (tx, st) => (await discrepancy(tx, st)).status !== "under_investigation",
      run: async (tx, st) => {
        await tx`select public.resolve_transfer_discrepancy(${(await discrepancy(tx, st)).id}, ${resolution})`;
        return true;
      },
    });
  }
  return steps;
}

function wasteStep(w: DemoWaste): Step {
  return {
    at: w.at,
    as: w.by,
    kind: "waste_recorded",
    label: `${w.key} ${w.type}`,
    run: async (tx, st) => {
      const lotCode = typeof w.lot === "string" ? w.lot : `${st.transfer.get(w.lot.request)!.code}-${w.lot.from}`;
      const [lot] = await tx`select id from public.lots where code = ${lotCode}`;
      if (!lot) throw new Error(`${w.key}: lot ${lotCode} not visible to ${w.by}`);
      const r = await keyed(tx`select public.record_waste(${lot.id}, ${w.qty}, ${w.type}::public.waste_type,
                                    ${w.reason}, ${w.key}) as r`);
      return r.result === "ok";
    },
  };
}

function settingStep(s: DemoSetting): Step {
  const entity = s.kind === "location" ? "location" : "app_user";
  return {
    at: s.at,
    as: "U-ADMIN",
    kind: "setting_edited",
    label: s.kind === "location" ? s.code : s.user,
    done: async (tx) =>
      (await tx`select 1 from public.audit_log where entity = ${entity} and reason = ${s.reason}`).length > 0,
    run: async (tx, st) => {
      if (s.kind === "location") {
        await tx`select public.update_location(${id(st.ids.locations, s.code)}::uuid, ${s.name_th}, null, ${s.reason})`;
      } else {
        const user = mock.master.users.find((u) => u.code === s.user)!;
        const siteIds = s.sites.map((c) => id(st.ids.sites, c));
        await tx`select public.update_app_user(${mockUserId(s.user)}::uuid, ${user.name_th},
                   ${pgArray(user.roles)}::public.app_role[], false, ${pgArray(siteIds)}::uuid[], true, ${s.reason})`;
      }
      return true;
    },
  };
}

export function demoSteps(): Step[] {
  const steps = [
    ...PURCHASE_ORDERS.flatMap(purchaseOrderSteps),
    ...baselinePoSteps(),
    ...REQUESTS.flatMap(requestSteps),
    ...WASTE.map(wasteStep),
    ...SETTINGS.map(settingStep),
  ];
  const opening = Date.parse(mock.opening.as_of);
  const now = Date.parse(MOCK_NOW);
  for (const s of steps) {
    const t = Date.parse(s.at);
    if (!(t > opening && t <= now)) throw new Error(`${s.label}: ${s.at} is outside the demo week`);
  }
  // Stable sort: steps at the same minute keep their declared order.
  return steps.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

/** Run `fn` as mock user `user` under RLS with the clock at `at`, like tests/helpers/db.ts. */
async function asUserAt<T>(tx: Tx, user: string, at: string, fn: () => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ sub: mockUserId(user), role: "authenticated", aud: "authenticated" });
  await tx`select set_config('app.now', ${at}, true), set_config('request.jwt.claims', ${claims}, true)`;
  await tx`set local role authenticated`;
  const result = await fn();
  await tx`reset role`;
  await tx`select set_config('request.jwt.claims', '', true)`;
  return result;
}

export type DemoResult = Record<Kind, { done: number; already: number }>;

/** Replay the demo week. Each step runs in its own `run` (transaction or savepoint). */
export async function seedDemo(run: Runner, log: (line: string) => void = () => {}): Promise<DemoResult> {
  const ids = await run(async (tx) => {
    const [app] = await tx`select count(*)::int as n from public.app_users`;
    if (app.n === 0) throw new Error("database is not seeded: run `pnpm db:reset` first");
    const map = async (table: string) =>
      new Map((await tx`select code, id from ${tx("public." + table)}`).map((r) => [r.code as string, r.id as string]));
    return {
      sites: await map("sites"),
      locations: await map("locations"),
      items: await map("items"),
      suppliers: await map("suppliers"),
    };
  });
  const st: State = { ids, request: new Map(), transfer: new Map() };
  const result = {} as DemoResult;

  for (const step of demoSteps()) {
    const changed = await run(async (tx) => {
      if (step.done && (await step.done(tx, st))) return false;
      return asUserAt(tx, step.as, step.at, () => step.run(tx, st));
    });
    const tally = (result[step.kind] ??= { done: 0, already: 0 });
    tally[changed ? "done" : "already"]++;
    log(
      `${step.at.slice(5, 16).replace("T", " ")}  ${changed ? "+" : "="} ${step.kind.padEnd(20)} ${step.as.padEnd(15)} ${step.label}`,
    );
  }
  return result;
}

/** Row counts that show what the demo produced; equal before and after a replay. */
export async function demoCounts(run: Runner) {
  return run(async (tx) => {
    const [row] = await tx`
      select
        (select count(*)::int from public.purchase_orders) as purchase_orders,
        (select count(*)::int from public.replenishment_requests) as requests,
        (select count(*)::int from public.transfers) as transfers,
        (select count(*)::int from public.transfer_discrepancies) as discrepancies,
        (select count(*)::int from public.waste_records) as waste_records,
        (select count(*)::int from public.lots) as lots,
        (select count(*)::int from public.stock_movements) as stock_movements,
        (select count(*)::int from public.audit_log) as audit_log,
        (select count(*)::int from public.command_log) as command_log,
        (select count(*)::int from public.lots l
          where l.qty_on_hand <> (select coalesce(sum(m.qty), 0) from public.stock_movements m where m.lot_id = l.id))
          as lots_off_ledger`;
    const byStatus = async (table: string, column = "status") =>
      Object.fromEntries(
        (
          await tx`select ${tx(column)}::text as k, count(*)::int as n from ${tx("public." + table)} group by 1 order by 1`
        ).map((r) => [r.k as string, r.n as number]),
      );
    return {
      ...(row as Record<
        | "purchase_orders"
        | "requests"
        | "transfers"
        | "discrepancies"
        | "waste_records"
        | "lots"
        | "stock_movements"
        | "audit_log"
        | "command_log"
        | "lots_off_ledger",
        number
      >),
      po_status: await byStatus("purchase_orders"),
      request_status: await byStatus("replenishment_requests"),
      transfer_status: await byStatus("transfers"),
      discrepancy_status: await byStatus("transfer_discrepancies"),
      waste_by_type: await byStatus("waste_records", "waste_type"),
    };
  });
}

async function main() {
  config({ path: ".env.local", quiet: true });
  const sql = postgres(requireEnv("DATABASE_URL"), { max: 1, onnotice: () => {} });
  const run: Runner = <T>(fn: (tx: Tx) => Promise<T>) => sql.begin(fn) as unknown as Promise<T>;
  try {
    const before = await demoCounts(run);
    const result = await seedDemo(run, (line) => console.log(`  ${line}`));
    const after = await demoCounts(run);

    console.log("\ndemo steps (done now / already done):");
    for (const [kind, { done, already }] of Object.entries(result))
      console.log(`  ${kind.padEnd(22)} ${done} / ${already}`);
    console.log("\ntotals (before → after):");
    for (const [k, v] of Object.entries(after)) {
      const b = before[k as keyof typeof before];
      const fmt = (x: unknown) => (typeof x === "object" ? JSON.stringify(x) : String(x));
      console.log(`  ${k.padEnd(20)} ${fmt(b) === fmt(v) ? fmt(v) : `${fmt(b)} → ${fmt(v)}`}`);
    }
    const changed = Object.values(result).reduce((n, t) => n + t.done, 0);
    console.log(changed ? `\ndemo seed applied ${changed} steps` : "\ndemo seed already applied; nothing changed");
    if (after.lots_off_ledger !== 0) throw new Error(`${after.lots_off_ledger} lots disagree with the ledger`);
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
