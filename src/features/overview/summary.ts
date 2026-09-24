// Pure KPI computation for the overview page. Rows come from RLS-scoped views, so every
// number is already limited to the sites the viewer may see.

export type OverviewLot = {
  lot_code: string;
  item_code?: string;
  item_name_th: string;
  site_name_th: string;
  expiry_status: string;
  days_to_expiry: number;
  available_qty: string;
  base_unit: string;
  value_thb: string;
};
export type OverviewBalance = {
  item_name_th: string;
  site_name_th: string;
  available_qty: string;
  reorder_point: string | null;
  lot_count: number;
  base_unit: string;
};

export type OverviewRows = {
  /** Bangkok calendar date, YYYY-MM-DD. */
  today: string;
  lots: OverviewLot[];
  balances: OverviewBalance[];
  pendingPoCount: number;
  inTransit: { transfer_code: string; qty: string }[];
  waste: { business_date: string; value_thb: string; waste_type: string }[];
  /** Recent ledger movements (signed qty). */
  movements: { occurred_at: string; qty: string; movement_type: string }[];
};

const bangkokDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

const money = (n: number) => Math.round(n * 100) / 100;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function summarizeOverview(rows: OverviewRows) {
  const holding = rows.lots.filter((l) => Number(l.available_qty) > 0);
  const attention = holding
    .filter((l) => l.expiry_status === "expired" || l.expiry_status === "near_expiry")
    .sort((a, b) => a.days_to_expiry - b.days_to_expiry);

  // A site's assortment is the items it holds lots of; "below" is strictly less than the point.
  const belowReorder = rows.balances
    .filter((b) => b.lot_count > 0 && b.reorder_point !== null && Number(b.available_qty) < Number(b.reorder_point))
    .sort(
      (a, b) => Number(a.available_qty) / Number(a.reorder_point) - Number(b.available_qty) / Number(b.reorder_point),
    );

  const days = Array.from({ length: 7 }, (_, i) => addDays(rows.today, i - 6));
  const perDay = new Map(days.map((d) => [d, 0]));
  for (const w of rows.waste) {
    if (perDay.has(w.business_date)) perDay.set(w.business_date, perDay.get(w.business_date)! + Number(w.value_thb));
  }
  const wasteSeries = days.map((date) => ({ date, value: money(perDay.get(date)!) }));

  const byType = new Map<string, number>();
  for (const w of rows.waste) {
    if (!perDay.has(w.business_date)) continue;
    byType.set(w.waste_type, (byType.get(w.waste_type) ?? 0) + Number(w.value_thb));
  }
  const wasteByType = [...byType]
    .map(([type, value]) => ({ type, value: money(value) }))
    .sort((a, b) => b.value - a.value);

  const activity = new Map(days.map((d) => [d, { in: 0, out: 0 }]));
  for (const m of rows.movements) {
    if (m.movement_type === "opening_balance") continue;
    const day = activity.get(bangkokDate(m.occurred_at));
    if (!day) continue;
    if (Number(m.qty) > 0) day.in += 1;
    else day.out += 1;
  }
  const activitySeries = days.map((date) => ({ date, ...activity.get(date)! }));

  return {
    expiredLots: attention.filter((l) => l.expiry_status === "expired").length,
    nearExpiryLots: attention.filter((l) => l.expiry_status === "near_expiry").length,
    attention,
    belowReorder,
    pendingPoCount: rows.pendingPoCount,
    inTransitTransfers: new Set(rows.inTransit.map((t) => t.transfer_code)).size,
    wasteWeekThb: money(wasteSeries.reduce((sum, d) => sum + d.value, 0)),
    wasteSeries,
    wasteByType,
    activitySeries,
    stockValueThb: money(holding.reduce((sum, l) => sum + Number(l.value_thb), 0)),
  };
}

export type OverviewSummary = ReturnType<typeof summarizeOverview>;
