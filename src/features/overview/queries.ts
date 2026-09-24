import "server-only";
import { createClient } from "@/lib/supabase/server";
import { summarizeOverview, type OverviewBalance, type OverviewLot } from "./summary";

const bangkokToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

const minusDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

export type RecentMovement = {
  id: number;
  occurred_at: string;
  movement_type: string;
  qty: string;
  base_unit: string;
  lot_code: string;
  actor_name: string | null;
};

/** Everything the overview needs, scoped to one site (or every accessible site when null). */
export async function loadOverview(siteId: string | null) {
  const supabase = await createClient();
  const today = bangkokToday();
  const bySite = <T extends { eq: (col: string, v: string) => T }>(q: T) => (siteId ? q.eq("site_id", siteId) : q);

  // Seven Bangkok days back, as a UTC instant (Bangkok is UTC+7 all year).
  const weekStart = new Date(`${minusDays(today, 6)}T00:00:00+07:00`).toISOString();

  const [lots, balances, pendingPo, inTransit, waste, recent, movements] = await Promise.all([
    bySite(
      supabase
        .from("lot_balances")
        .select(
          "lot_code, item_code, item_name_th, site_name_th, expiry_status, days_to_expiry, available_qty, base_unit, value_thb",
        )
        .gt("on_hand_qty", 0),
    ),
    bySite(
      supabase
        .from("stock_balances")
        .select("item_name_th, site_name_th, available_qty, reorder_point, lot_count, base_unit"),
    ),
    bySite(
      supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
    ),
    siteId
      ? supabase
          .from("transfers_in_transit")
          .select("transfer_code, qty")
          .or(`from_site_id.eq.${siteId},to_site_id.eq.${siteId}`)
      : supabase.from("transfers_in_transit").select("transfer_code, qty"),
    bySite(
      supabase
        .from("waste_record_details")
        .select("business_date, value_thb, waste_type")
        .gte("business_date", minusDays(today, 6)),
    ),
    bySite(
      supabase
        .from("stock_movement_history")
        .select("id, occurred_at, movement_type, qty, base_unit, lot_code, actor_name")
        .order("occurred_at", { ascending: false })
        .limit(8),
    ),
    bySite(
      supabase
        .from("stock_movement_history")
        .select("occurred_at, qty, movement_type")
        .gte("occurred_at", weekStart)
        .limit(5000),
    ),
  ]);

  const summary = summarizeOverview({
    today,
    lots: (lots.data ?? []) as unknown as OverviewLot[],
    balances: (balances.data ?? []) as unknown as OverviewBalance[],
    pendingPoCount: pendingPo.count ?? 0,
    inTransit: (inTransit.data ?? []).map((t) => ({ transfer_code: String(t.transfer_code), qty: String(t.qty) })),
    waste: (waste.data ?? []).map((w) => ({
      business_date: String(w.business_date),
      value_thb: String(w.value_thb),
      waste_type: String(w.waste_type),
    })),
    movements: (movements.data ?? []).map((m) => ({
      occurred_at: String(m.occurred_at),
      qty: String(m.qty),
      movement_type: String(m.movement_type),
    })),
  });

  return { summary, recent: (recent.data ?? []) as unknown as RecentMovement[] };
}
