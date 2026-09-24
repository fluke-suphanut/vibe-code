import "server-only";
import { addDecimals } from "@/lib/decimal";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";
import type { ExpiryStatus } from "@/features/stock/labels";
import type { WasteType } from "./labels";

type DetailRow = Database["public"]["Views"]["waste_record_details"]["Row"];

// numeric columns come as text so quantities and money stay exact decimal strings (see
// src/features/stock/queries.ts).
const DECIMALS = ["qty", "entered_qty", "unit_cost_thb", "value_thb"] as const satisfies (keyof DetailRow)[];
const OTHERS = [
  "id", "code", "site_id", "site_code", "site_name_th", "location_code", "location_name_th", "item_code",
  "item_name_th", "base_unit", "lot_id", "lot_code", "expires_on", "waste_type", "reason", "entered_unit",
  "evidence", "source_type", "source_id", "recorded_by_name", "recorded_at", "business_date",
] as const satisfies (keyof DetailRow)[];
const SELECT = [...OTHERS, ...DECIMALS.map((c) => `${c}::text`)].join(",");

export type WasteRecord = {
  [K in (typeof OTHERS)[number]]: NonNullable<DetailRow[K]>;
} & {
  qty: string;
  unit_cost_thb: string;
  value_thb: string;
  entered_qty: string | null;
  entered_unit: string | null;
  evidence: string | null;
  source_id: string | null;
  recorded_by_name: string | null;
  base_unit: BaseUnit;
  waste_type: WasteType;
};

export type WasteFilter = {
  /** Site id, or null for every site the caller can see (RLS decides which). */
  siteId: string | null;
  type?: WasteType | "";
  /** Bangkok business dates, inclusive ("YYYY-MM-DD"). */
  from?: string;
  to?: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Waste records, newest first. */
export async function listWasteRecords({ siteId, type, from, to }: WasteFilter): Promise<WasteRecord[]> {
  const supabase = await createClient();
  let query = supabase.from("waste_record_details").select(SELECT);
  if (siteId) query = query.eq("site_id", siteId);
  if (type) query = query.eq("waste_type", type);
  if (from && DATE.test(from)) query = query.gte("business_date", from);
  if (to && DATE.test(to)) query = query.lte("business_date", to);
  const { data, error } = await query.order("recorded_at", { ascending: false }).order("code", { ascending: false }).limit(1000);
  if (error) throw error;
  return (data ?? []) as unknown as WasteRecord[];
}

export type WasteSummaryRow = { type: WasteType; count: number; valueThb: string };

/** Count and value per waste type ("รายงานสาเหตุ/มูลค่า", spec §8.6), largest value first. */
export function summarizeWaste(records: WasteRecord[]): { rows: WasteSummaryRow[]; totalThb: string; count: number } {
  const byType = new Map<WasteType, WasteSummaryRow>();
  for (const r of records) {
    const row = byType.get(r.waste_type) ?? { type: r.waste_type, count: 0, valueThb: "0" };
    row.count += 1;
    row.valueThb = addDecimals(row.valueThb, r.value_thb);
    byType.set(r.waste_type, row);
  }
  const rows = [...byType.values()].sort((a, b) => Number(b.valueThb) - Number(a.valueThb) || a.type.localeCompare(b.type));
  return { rows, totalThb: addDecimals("0", ...records.map((r) => r.value_thb)), count: records.length };
}

export type WasteLot = {
  lot_id: string;
  lot_code: string;
  item_id: string;
  item_code: string;
  item_name_th: string;
  category: string;
  location_name_th: string;
  base_unit: BaseUnit;
  expires_on: string;
  days_to_expiry: number;
  expiry_status: ExpiryStatus;
  /** On hand − reserved: the most that can be wasted. */
  available_qty: string;
  on_hand_qty: string;
  unit_cost_thb: string;
  units: { unit: string; to_base: number }[];
};

/** Lots of a site with stock left (expired ones included), for the waste form. */
export async function listWasteLots(siteId: string): Promise<WasteLot[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lot_balances")
    .select(
      "lot_id, lot_code, item_id, item_code, item_name_th, category, location_name_th, base_unit, expires_on, days_to_expiry, expiry_status, available_qty::text, on_hand_qty::text, unit_cost_thb::text",
    )
    .eq("site_id", siteId)
    .gt("on_hand_qty", 0)
    .order("category")
    .order("item_code")
    .order("expires_on")
    .order("received_at");
  if (error) throw error;
  const lots = (data ?? []) as unknown as Omit<WasteLot, "units">[];
  if (!lots.length) return [];

  const { data: units, error: unitError } = await supabase
    .from("item_units")
    .select("item_id, unit, to_base")
    .in("item_id", [...new Set(lots.map((l) => l.item_id))])
    .order("to_base");
  if (unitError) throw unitError;
  return lots.map((l) => ({
    ...l,
    units: (units ?? []).filter((u) => u.item_id === l.item_id).map(({ unit, to_base }) => ({ unit, to_base })),
  }));
}
