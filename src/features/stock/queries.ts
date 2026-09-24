import "server-only";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";
import type { ExpiryStatus, MovementType } from "./labels";

type Views = Database["public"]["Views"];
type LotRow = Views["lot_balances"]["Row"];
type MovementViewRow = Views["stock_movement_history"]["Row"];
// View columns are typed nullable by the generator; these views never return nulls in them.
type Filled<T> = { [K in keyof T]-?: NonNullable<T[K]> };

// numeric columns. PostgREST sends numeric as a JSON number, which JSON.parse turns into a float
// (drift, and no digits past 2^53), so they are selected as text and handled as exact decimal
// strings (@/lib/decimal, @/lib/format) all the way to the screen.
const LOT_DECIMALS = [
  "on_hand_qty", "reserved_qty", "available_qty", "usable_qty", "unit_cost_thb", "value_thb",
  "qty_received", "qty_transferred_in", "qty_restocked", "qty_used", "qty_transferred_out", "qty_wasted",
  "qty_adjusted",
] as const satisfies (keyof LotRow)[];
const LOT_OTHERS = [
  "site_id", "site_code", "site_name_th", "site_type", "location_id", "location_code", "location_name_th",
  "item_id", "item_code", "item_name_th", "category", "base_unit", "lot_policy", "lot_id", "lot_code",
  "received_at", "expires_on", "days_to_expiry", "expiry_status", "last_movement_at",
] as const satisfies (keyof LotRow)[];
const MOVEMENT_DECIMALS = ["qty", "balance_after", "unit_cost_thb", "value_thb"] as const satisfies (keyof MovementViewRow)[];
const MOVEMENT_OTHERS = [
  "id", "occurred_at", "movement_type", "lot_id", "lot_code", "site_id", "location_id", "item_id", "base_unit",
  "source_type", "source_id", "reverses_id", "reverses_type", "note", "actor_id", "actor_name",
] as const satisfies (keyof MovementViewRow)[];

// Compile-time check that the lists above name every view column, so none is dropped silently.
type Unlisted<Row, L extends readonly PropertyKey[]> = Exclude<keyof Row, L[number]>;
const everyColumn = <T extends [never]>(): T | true => true;
everyColumn<[Unlisted<LotRow, [...typeof LOT_DECIMALS, ...typeof LOT_OTHERS]>]>();
everyColumn<[Unlisted<MovementViewRow, [...typeof MOVEMENT_DECIMALS, ...typeof MOVEMENT_OTHERS]>]>();

const selectWithText = (decimals: readonly string[], others: readonly string[]) =>
  [...others, ...decimals.map((c) => `${c}::text`)].join(",");
const LOT_SELECT = selectWithText(LOT_DECIMALS, LOT_OTHERS);
const MOVEMENT_SELECT = selectWithText(MOVEMENT_DECIMALS, MOVEMENT_OTHERS);

export type LotBalance = Omit<
  Filled<LotRow>,
  "base_unit" | "expiry_status" | "last_movement_at" | (typeof LOT_DECIMALS)[number]
> &
  Record<(typeof LOT_DECIMALS)[number], string> & {
    base_unit: BaseUnit;
    expiry_status: ExpiryStatus;
    last_movement_at: string | null;
  };

export type MovementRow = Omit<
  Filled<MovementViewRow>,
  | "base_unit"
  | "movement_type"
  | "reverses_type"
  | "reverses_id"
  | "actor_id"
  | "actor_name"
  | "note"
  | (typeof MOVEMENT_DECIMALS)[number]
> &
  Record<(typeof MOVEMENT_DECIMALS)[number], string> & {
    base_unit: BaseUnit;
    movement_type: MovementType;
    reverses_type: MovementType | null;
    reverses_id: number | null;
    actor_name: string | null;
    note: string | null;
  };

export type StockFilter = {
  /** Site id, or null for every site the caller can see (RLS decides which). */
  siteId: string | null;
  category?: string;
  q?: string;
  status?: ExpiryStatus | "";
  /** Include lots whose stock is used up. */
  includeEmpty?: boolean;
};

/** Lots with their §6 balances, ordered by site, category, item, then lot policy order. */
export async function listLotBalances({ siteId, includeEmpty }: Pick<StockFilter, "siteId" | "includeEmpty">) {
  const supabase = await createClient();
  let query = supabase.from("lot_balances").select(LOT_SELECT);
  if (siteId) query = query.eq("site_id", siteId);
  if (!includeEmpty) query = query.gt("on_hand_qty", 0);
  const { data, error } = await query
    .order("site_type")
    .order("site_code")
    .order("category")
    .order("item_code")
    .order("expires_on")
    .order("received_at");
  if (error) throw error;
  return (data ?? []) as unknown as LotBalance[];
}

/** Case-insensitive match on item name, item code or lot code; category and status match exactly. */
export function filterLots(lots: LotBalance[], { category, q, status }: Omit<StockFilter, "siteId" | "includeEmpty">) {
  const needle = q?.trim().toLocaleLowerCase("th") ?? "";
  return lots.filter(
    (l) =>
      (!category || l.category === category) &&
      (!status || l.expiry_status === status) &&
      (!needle ||
        l.item_name_th.toLocaleLowerCase("th").includes(needle) ||
        l.item_code.toLocaleLowerCase("th").includes(needle) ||
        l.lot_code.toLocaleLowerCase("th").includes(needle)),
  );
}

export const lotCategories = (lots: LotBalance[]) =>
  [...new Set(lots.map((l) => l.category))].sort((a, b) => a.localeCompare(b, "th"));

export async function getLot(id: string): Promise<LotBalance | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("lot_balances").select(LOT_SELECT).eq("lot_id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as LotBalance | null;
}

/** Every movement of a lot, oldest first, with the running balance after each. */
export async function getLotMovements(lotId: string): Promise<MovementRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_movement_history")
    .select(MOVEMENT_SELECT)
    .eq("lot_id", lotId)
    .order("id");
  if (error) throw error;
  return (data ?? []) as unknown as MovementRow[];
}
