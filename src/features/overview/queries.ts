import "server-only";
import { createClient } from "@/lib/supabase/server";
import { lastSevenDays, summarizeOverview, type OverviewBalance, type OverviewLot } from "./summary";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const bangkokToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
/** Start of a Bangkok calendar day as a UTC instant (Bangkok is UTC+7 all year). */
const bangkokDayStart = (date: string) => new Date(`${date}T00:00:00+07:00`).toISOString();

/** Data API responses are capped at max_rows (1000); page through anything that can be larger. */
const PAGE = 1000;
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export type RecentMovement = {
  id: number;
  occurred_at: string;
  movement_type: string;
  qty: string;
  base_unit: string;
  lot_code: string;
  actor_name: string | null;
};

/** Movement counts per Bangkok day (in = positive qty, out = negative), opening balances excluded. */
async function activityCounts(supabase: Supabase, siteId: string | null, days: string[]) {
  const count = async (date: string, direction: "in" | "out") => {
    let q = supabase
      .from("stock_movement_history")
      .select("id", { count: "exact", head: true })
      .neq("movement_type", "opening_balance")
      .gte("occurred_at", bangkokDayStart(date))
      .lt("occurred_at", bangkokDayStart(nextDay(date)));
    q = direction === "in" ? q.gt("qty", 0) : q.lt("qty", 0);
    if (siteId) q = q.eq("site_id", siteId);
    return (await q).count ?? 0;
  };
  return Promise.all(days.map(async (date) => ({ date, in: await count(date, "in"), out: await count(date, "out") })));
}

const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Everything the overview needs, scoped to one site (or every accessible site when null). */
export async function loadOverview(siteId: string | null) {
  const supabase = await createClient();
  const today = bangkokToday();
  const days = lastSevenDays(today);
  const bySite = <T extends { eq: (col: string, v: string) => T }>(q: T) => (siteId ? q.eq("site_id", siteId) : q);

  const lotCount = (status: "expired" | "near_expiry") =>
    bySite(
      supabase
        .from("lot_balances")
        .select("lot_id", { count: "exact", head: true })
        .gt("on_hand_qty", 0)
        .eq("expiry_status", status),
    );

  const [expired, near, attention, balances, pendingPo, inTransit, waste, recent, activity] = await Promise.all([
    lotCount("expired"),
    lotCount("near_expiry"),
    bySite(
      supabase
        .from("lot_balances")
        .select(
          "lot_code, item_code, item_name_th, site_name_th, expiry_status, days_to_expiry, available_qty, base_unit",
        )
        .gt("on_hand_qty", 0)
        .in("expiry_status", ["expired", "near_expiry"])
        .order("days_to_expiry")
        .order("lot_code")
        .limit(6),
    ),
    fetchAll((from, to) =>
      bySite(
        supabase
          .from("stock_balances")
          .select("item_name_th, site_name_th, available_qty, reorder_point, base_unit, value_thb")
          .order("site_id")
          .order("item_id")
          .range(from, to),
      ),
    ),
    bySite(
      supabase.from("purchase_orders").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
    ),
    fetchAll((from, to) => {
      const q = supabase
        .from("transfers_in_transit")
        .select("transfer_code, qty")
        .order("transfer_line_id")
        .range(from, to);
      return siteId ? q.or(`from_site_id.eq.${siteId},to_site_id.eq.${siteId}`) : q;
    }),
    fetchAll((from, to) =>
      bySite(
        supabase
          .from("waste_record_details")
          .select("business_date, value_thb, waste_type")
          .gte("business_date", days[0])
          .order("id")
          .range(from, to),
      ),
    ),
    bySite(
      supabase
        .from("stock_movement_history")
        .select("id, occurred_at, movement_type, qty, base_unit, lot_code, actor_name")
        .order("occurred_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(8),
    ),
    activityCounts(supabase, siteId, days),
  ]);

  const summary = summarizeOverview({
    today,
    expiredLotCount: expired.count ?? 0,
    nearExpiryLotCount: near.count ?? 0,
    attention: (attention.data ?? []) as unknown as OverviewLot[],
    balances: balances as unknown as OverviewBalance[],
    pendingPoCount: pendingPo.count ?? 0,
    inTransit: inTransit.map((t) => ({ transfer_code: String(t.transfer_code), qty: String(t.qty) })),
    waste: waste.map((w) => ({
      business_date: String(w.business_date),
      value_thb: String(w.value_thb),
      waste_type: String(w.waste_type),
    })),
    activity,
  });

  return { summary, recent: (recent.data ?? []) as unknown as RecentMovement[] };
}
