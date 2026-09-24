// Typed access to the mock-data JSON for seed modules and tests.
// Shapes follow the JSON files; see mock-data/README.md for conventions.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { v5 as uuidv5 } from "uuid";

const dir = join(process.cwd(), "mock-data");
const load = <T>(file: string): T => JSON.parse(readFileSync(join(dir, file), "utf8")) as T;

export type Master = {
  sites: { code: string; type: "central" | "branch"; name_th: string; timezone: string; pilot?: boolean }[];
  locations: { code: string; site: string; name_th: string }[];
  roles: { code: string; name_th: string }[];
  users: { code: string; email: string; name_th: string; roles: string[]; sites: string[] }[];
  base_units: { code: string; name_th: string }[];
  items: {
    code: string;
    name_th: string;
    category: string;
    base_unit: string;
    lot_policy: "FEFO" | "FIFO";
    storage: string;
    shelf_life_days: number;
    reorder_point: { central: number; branch: number };
    units: { unit: string; to_base: number }[];
  }[];
  suppliers: { code: string; name_th: string; contact: string; lead_time_days: number }[];
  supplier_prices: {
    supplier: string;
    item: string;
    purchase_unit: string;
    price_thb: number;
    min_order_qty: number;
  }[];
};

export type Adjustment =
  | { type: "add"; item: string; qty: number }
  | { type: "remove"; item: string }
  | { type: "replace"; from: string; to: string };

export type Recipes = {
  menus: {
    pos_menu_code: string;
    name_th: string;
    price_thb: number;
    recipe: string | null;
    intentionally_unmapped?: boolean;
  }[];
  recipes: {
    code: string;
    name_th: string;
    versions: {
      version: number;
      effective_from: string;
      change_reason?: string;
      ingredients: { item: string; qty: number }[];
    }[];
    options: { pos_option_code: string; name_th: string; price_thb: number; adjustments: Adjustment[] }[];
  }[];
};

export type OpeningStock = {
  as_of: string;
  posted_by: string;
  lots: {
    lot_code: string;
    item: string;
    location: string;
    qty: number;
    unit_cost_thb: number;
    received_at: string;
    expires_on: string;
  }[];
};

export type Documents = {
  purchase_orders: {
    code: string;
    supplier: string;
    site: string;
    status: string;
    created_by: string;
    created_at: string;
    approved_by?: string;
    approved_at?: string;
    rejected_by?: string;
    rejected_at?: string;
    rejection_reason?: string;
    reason: string;
    expected_on?: string;
    lines: { item: string; qty: number; purchase_unit: string; unit_price_thb: number }[];
  }[];
  replenishment_requests: {
    code: string;
    site: string;
    status: string;
    requested_by: string;
    requested_at: string;
    approved_by?: string;
    approved_at?: string;
    lines: { item: string; qty: number }[];
  }[];
};

export type PosLine = {
  line_id: string;
  menu_code: string;
  qty: number;
  options: string[];
  unit_price_thb: number;
  discount_thb: number;
  refund_disposition?: "waste" | "restock_inspected";
};
export type PosEvent = {
  event_id: string;
  event_type: "sale.completed" | "sale.cancelled" | "sale.refunded";
  source: string;
  branch_code: string;
  order_id: string;
  original_event_id?: string;
  business_date: string;
  occurred_at: string;
  received_at?: string;
  lines: PosLine[];
};
export type PosEvents = { sources: { code: string; sites: string[]; secret_env: string }[]; events: PosEvent[] };

export type ScenarioStep = {
  actor: string;
  command: string;
  input?: Record<string, unknown>;
  expect?: Record<string, unknown>;
  replay_of_previous?: boolean;
};
export type Scenarios = {
  now: string;
  near_expiry_days: number;
  scenarios: { id: string; title: string; spec: string[]; ticket: string; after?: string[]; steps: ScenarioStep[] }[];
};

export const mock = {
  master: load<Master>("master.json"),
  recipes: load<Recipes>("recipes.json"),
  opening: load<OpeningStock>("opening-stock.json"),
  documents: load<Documents>("documents.json"),
  pos: load<PosEvents>("pos-events.json"),
  scenarios: load<Scenarios>("scenarios.json"),
};

export const MOCK_NOW = mock.scenarios.now;

// Deterministic UUIDs for mock users so tests and seeds agree without lookups.
const NAMESPACE = "6f1c1c2e-5b5a-4f37-9d3c-2a4f0e6b8a11";
export const mockUserId = (code: string) => uuidv5(`user:${code}`, NAMESPACE);

export function scenario(id: string) {
  const s = mock.scenarios.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`unknown scenario ${id}`);
  return s;
}

export function posEvent(id: string) {
  const e = mock.pos.events.find((x) => x.event_id === id);
  if (!e) throw new Error(`unknown POS event ${id}`);
  return e;
}
