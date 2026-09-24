import "server-only";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";
import type { ExpiryStatus, MovementType } from "./labels";

type Views = Database["public"]["Views"];
// View columns are typed nullable by the generator; these views never return nulls in them.
type Filled<T> = { [K in keyof T]-?: NonNullable<T[K]> };

export type LotBalance = Omit<Filled<Views["lot_balances"]["Row"]>, "base_unit" | "expiry_status" | "last_movement_at"> & {
  base_unit: BaseUnit;
  expiry_status: ExpiryStatus;
  last_movement_at: string | null;
};

export type MovementRow = Omit<
  Filled<Views["stock_movement_history"]["Row"]>,
  "base_unit" | "movement_type" | "reverses_type" | "reverses_id" | "actor_id" | "actor_name" | "note"
> & {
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
  let query = supabase.from("lot_balances").select("*");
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
  return (data ?? []) as LotBalance[];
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

export type ItemGroup = {
  siteId: string;
  siteName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: string;
  baseUnit: BaseUnit;
  lotPolicy: LotBalance["lot_policy"];
  onHand: number;
  reserved: number;
  available: number;
  usable: number;
  lots: LotBalance[];
};

export type SiteGroup = { siteId: string; siteCode: string; siteName: string; items: ItemGroup[] };

/** Groups lots by site and item, summing the item totals. Input order is kept. */
export function groupLots(lots: LotBalance[]): SiteGroup[] {
  const sites = new Map<string, SiteGroup>();
  const items = new Map<string, ItemGroup>();
  for (const l of lots) {
    let site = sites.get(l.site_id);
    if (!site) {
      site = { siteId: l.site_id, siteCode: l.site_code, siteName: l.site_name_th, items: [] };
      sites.set(l.site_id, site);
    }
    const key = `${l.site_id}|${l.item_id}`;
    let item = items.get(key);
    if (!item) {
      item = {
        siteId: l.site_id,
        siteName: l.site_name_th,
        itemId: l.item_id,
        itemCode: l.item_code,
        itemName: l.item_name_th,
        category: l.category,
        baseUnit: l.base_unit,
        lotPolicy: l.lot_policy,
        onHand: 0,
        reserved: 0,
        available: 0,
        usable: 0,
        lots: [],
      };
      items.set(key, item);
      site.items.push(item);
    }
    item.onHand += Number(l.on_hand_qty);
    item.reserved += Number(l.reserved_qty);
    item.available += Number(l.available_qty);
    item.usable += Number(l.usable_qty);
    item.lots.push(l);
  }
  // Within an item, list lots in the order the picker takes them.
  for (const item of items.values()) item.lots.sort(pickOrder(item.lotPolicy));
  return [...sites.values()];
}

/** The lot picker's order (app.pick_lots): FEFO by expiry then receipt, FIFO by receipt. */
export const pickOrder =
  (policy: LotBalance["lot_policy"]) =>
  (a: LotBalance, b: LotBalance): number =>
    (policy === "FEFO" ? a.expires_on.localeCompare(b.expires_on) : 0) ||
    a.received_at.localeCompare(b.received_at) ||
    a.lot_id.localeCompare(b.lot_id);

export async function getLot(id: string): Promise<LotBalance | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("lot_balances").select("*").eq("lot_id", id).maybeSingle();
  if (error) throw error;
  return data as LotBalance | null;
}

/** Every movement of a lot, oldest first, with the running balance after each. */
export async function getLotMovements(lotId: string): Promise<MovementRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_movement_history")
    .select("*")
    .eq("lot_id", lotId)
    .order("id");
  if (error) throw error;
  return (data ?? []) as MovementRow[];
}
