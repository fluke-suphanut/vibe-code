// Pure grouping of lot balances for the stock page; no data access, so it is unit-tested.
import { addDecimals } from "@/lib/decimal";
import type { BaseUnit } from "@/lib/units";
import type { LotBalance } from "./queries";

export type ItemGroup = {
  siteId: string;
  siteName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: string;
  baseUnit: BaseUnit;
  lotPolicy: LotBalance["lot_policy"];
  /** Totals over the item's lots, exact decimal strings (see @/lib/decimal). */
  onHand: string;
  reserved: string;
  available: string;
  usable: string;
  lots: LotBalance[];
};

export type SiteGroup = { siteId: string; siteCode: string; siteName: string; items: ItemGroup[] };

/** Groups lots by site and item, summing the item totals exactly. Input order is kept. */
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
        onHand: "0",
        reserved: "0",
        available: "0",
        usable: "0",
        lots: [],
      };
      items.set(key, item);
      site.items.push(item);
    }
    item.lots.push(l);
  }
  for (const item of items.values()) {
    // Summed in exact decimals: numeric strings through Number() drift and lose digits past 2^53.
    item.onHand = addDecimals(...item.lots.map((l) => l.on_hand_qty));
    item.reserved = addDecimals(...item.lots.map((l) => l.reserved_qty));
    item.available = addDecimals(...item.lots.map((l) => l.available_qty));
    item.usable = addDecimals(...item.lots.map((l) => l.usable_qty));
    // Within an item, list lots in the order the picker takes them.
    item.lots.sort(pickOrder(item.lotPolicy));
  }
  return [...sites.values()];
}

/** The lot picker's order (app.pick_lots): FEFO by expiry then receipt, FIFO by receipt. */
export const pickOrder =
  (policy: LotBalance["lot_policy"]) =>
  (a: LotBalance, b: LotBalance): number =>
    (policy === "FEFO" ? a.expires_on.localeCompare(b.expires_on) : 0) ||
    a.received_at.localeCompare(b.received_at) ||
    a.lot_id.localeCompare(b.lot_id);
