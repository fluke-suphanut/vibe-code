import "server-only";
import type { Tables } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";
import type { PoStatus } from "./labels";

// Reads for the purchasing screens. Everything goes through RLS: purchasing, approvers,
// warehouse, executives and admins see POs of the sites they can access.

export type Supplier = Tables<"suppliers">;
export type SupplierPrice = Pick<
  Tables<"supplier_prices">,
  "id" | "supplier_id" | "item_id" | "purchase_unit" | "price_thb" | "min_order_qty"
>;
export type SupplierPriceRow = SupplierPrice & {
  item: { code: string; name_th: string; base_unit: BaseUnit; item_units: { unit: string; to_base: number }[] };
};
export type SupplierWithPrices = Supplier & { supplier_prices: SupplierPriceRow[] };

export type PoLine = Pick<
  Tables<"purchase_order_lines">,
  | "id"
  | "line_no"
  | "item_id"
  | "qty"
  | "purchase_unit"
  | "unit_to_base"
  | "qty_base"
  | "unit_price_thb"
  | "amount_thb"
  | "note"
> & { item: { code: string; name_th: string; base_unit: BaseUnit } };

export type PurchaseOrder = Tables<"purchase_orders"> & {
  supplier: Pick<Supplier, "id" | "code" | "name_th" | "contact" | "lead_time_days">;
  site: { id: string; code: string; name_th: string };
  purchase_order_lines: PoLine[];
};

export type PoSummary = PurchaseOrder & { total_thb: number };

export type PurchasingSettings = Pick<Tables<"purchasing_settings">, "separation_of_duties" | "allow_branch_po">;

const PO_SELECT = `*,
  supplier:suppliers(id, code, name_th, contact, lead_time_days),
  site:sites(id, code, name_th),
  purchase_order_lines(id, line_no, item_id, qty, purchase_unit, unit_to_base, qty_base, unit_price_thb, amount_thb, note,
                       item:items(code, name_th, base_unit))`;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export const poTotal = (po: Pick<PurchaseOrder, "purchase_order_lines">) =>
  po.purchase_order_lines.reduce((sum, l) => sum + Number(l.amount_thb ?? 0), 0);

const withTotal = (po: PurchaseOrder): PoSummary => ({
  ...po,
  purchase_order_lines: [...po.purchase_order_lines].sort((a, b) => a.line_no - b.line_no),
  total_thb: poTotal(po),
});

/** POs newest first, optionally for one site and/or one status. */
export async function listPurchaseOrders(filter: { siteId?: string; status?: PoStatus } = {}): Promise<PoSummary[]> {
  const supabase = await createClient();
  let query = supabase.from("purchase_orders").select(PO_SELECT).order("created_at", { ascending: false });
  if (filter.siteId) query = query.eq("site_id", filter.siteId);
  if (filter.status) query = query.eq("status", filter.status);
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as PurchaseOrder[]).map(withTotal);
}

export async function getPurchaseOrder(id: string): Promise<PoSummary | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchase_orders").select(PO_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? withTotal(data as unknown as PurchaseOrder) : null;
}

/** Names of the people on visible POs, by user id (app_users itself is admin-only). */
export async function poActorNames(): Promise<Map<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("po_actor_names");
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.user_id, r.name_th]));
}

const PRICE_SELECT =
  "id, supplier_id, item_id, purchase_unit, price_thb, min_order_qty, item:items(code, name_th, base_unit, item_units(unit, to_base))";

const sortPrices = (s: SupplierWithPrices): SupplierWithPrices => ({
  ...s,
  supplier_prices: [...s.supplier_prices].sort(
    (a, b) =>
      a.item.name_th.localeCompare(b.item.name_th, "th") || a.purchase_unit.localeCompare(b.purchase_unit, "th"),
  ),
});

/** Suppliers by code with their prices (prices are empty for roles that cannot read them). */
export async function listSuppliers(): Promise<SupplierWithPrices[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("suppliers").select(`*, supplier_prices(${PRICE_SELECT})`).order("code");
  if (error) throw error;
  return ((data ?? []) as unknown as SupplierWithPrices[]).map(sortPrices);
}

export async function getSupplier(id: string): Promise<SupplierWithPrices | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select(`*, supplier_prices(${PRICE_SELECT})`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? sortPrices(data as unknown as SupplierWithPrices) : null;
}

export async function getPurchasingSettings(): Promise<PurchasingSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchasing_settings")
    .select("separation_of_duties, allow_branch_po")
    .maybeSingle();
  if (error) throw error;
  return data ?? { separation_of_duties: true, allow_branch_po: false };
}

/** Everything the PO form needs: active suppliers and items, all prices, and the sites a PO may be for. */
export async function poFormData(sites: { id: string; type: string; name_th: string }[]) {
  const supabase = await createClient();
  const [suppliers, { data: items, error }, settings] = await Promise.all([
    listSuppliers(),
    supabase
      .from("items")
      .select("id, code, name_th, base_unit, is_active, item_units(unit, to_base)")
      .order("name_th"),
    getPurchasingSettings(),
  ]);
  if (error) throw error;
  return {
    suppliers: suppliers.filter((s) => s.is_active).map((s) => ({ id: s.id, code: s.code, name_th: s.name_th })),
    prices: suppliers.flatMap((s) =>
      s.supplier_prices.map((p) => ({
        supplier_id: s.id,
        item_id: p.item_id,
        purchase_unit: p.purchase_unit,
        price_thb: p.price_thb,
        min_order_qty: p.min_order_qty,
      })),
    ),
    items: (items ?? [])
      .filter((i) => i.is_active)
      .map((i) => ({
        id: i.id,
        code: i.code,
        name_th: i.name_th,
        base_unit: i.base_unit as BaseUnit,
        units: [...i.item_units].sort((a, b) => a.to_base - b.to_base),
      }))
      .sort((a, b) => a.name_th.localeCompare(b.name_th, "th")),
    sites: sites
      .filter((s) => settings.allow_branch_po || s.type === "central")
      .map((s) => ({ id: s.id, name_th: s.name_th })),
  };
}
