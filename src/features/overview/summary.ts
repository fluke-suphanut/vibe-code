// Pure KPI computation for the overview page. Rows come from RLS-scoped views, so every
// number is already limited to the sites the viewer may see. Anything that could exceed the
// Data API row cap (max_rows) arrives pre-counted from the server, never as raw rows.

export type OverviewLot = {
  lot_code: string;
  item_code: string;
  item_name_th: string;
  site_name_th: string;
  expiry_status: string;
  days_to_expiry: number;
  available_qty: string;
  base_unit: string;
};
export type OverviewBalance = {
  item_name_th: string;
  site_name_th: string;
  available_qty: string;
  reorder_point: string | null;
  base_unit: string;
  /** Value of stock on hand (reserved included). */
  value_thb: string;
};

export type OverviewRows = {
  /** Bangkok calendar date, YYYY-MM-DD. */
  today: string;
  /** Server-side counts of lots still holding stock. */
  expiredLotCount: number;
  nearExpiryLotCount: number;
  /** The most urgent expired / near-expiry lots (a short list, any order). */
  attention: OverviewLot[];
  /** One row per site × item the site has ever held (stock_balances). */
  balances: OverviewBalance[];
  pendingPoCount: number;
  inTransit: { transfer_code: string; qty: string }[];
  waste: { business_date: string; value_thb: string; waste_type: string }[];
  /** Server-side movement counts per Bangkok day; missing days count as zero. */
  activity: { date: string; in: number; out: number }[];
};

const money = (n: number) => Math.round(n * 100) / 100;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The 7 Bangkok dates ending today, oldest first. */
export const lastSevenDays = (today: string) => Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

export function summarizeOverview(rows: OverviewRows) {
  const attention = [...rows.attention].sort((a, b) => a.days_to_expiry - b.days_to_expiry);

  // A site's assortment is every item it has held; "below" is strictly less than the point,
  // so an item that ran out entirely is included (and sorts first).
  const belowReorder = rows.balances
    .filter((b) => b.reorder_point !== null && Number(b.available_qty) < Number(b.reorder_point))
    .sort(
      (a, b) => Number(a.available_qty) / Number(a.reorder_point) - Number(b.available_qty) / Number(b.reorder_point),
    );

  const days = lastSevenDays(rows.today);
  const perDay = new Map(days.map((d) => [d, 0]));
  const byType = new Map<string, number>();
  for (const w of rows.waste) {
    if (!perDay.has(w.business_date)) continue;
    perDay.set(w.business_date, perDay.get(w.business_date)! + Number(w.value_thb));
    byType.set(w.waste_type, (byType.get(w.waste_type) ?? 0) + Number(w.value_thb));
  }
  const wasteSeries = days.map((date) => ({ date, value: money(perDay.get(date)!) }));
  const wasteByType = [...byType]
    .map(([type, value]) => ({ type, value: money(value) }))
    .sort((a, b) => b.value - a.value);

  const activityByDay = new Map(rows.activity.map((a) => [a.date, a]));
  const activitySeries = days.map((date) => ({
    date,
    in: activityByDay.get(date)?.in ?? 0,
    out: activityByDay.get(date)?.out ?? 0,
  }));

  return {
    expiredLots: rows.expiredLotCount,
    nearExpiryLots: rows.nearExpiryLotCount,
    attention,
    belowReorder,
    pendingPoCount: rows.pendingPoCount,
    inTransitTransfers: new Set(rows.inTransit.map((t) => t.transfer_code)).size,
    wasteWeekThb: money(wasteSeries.reduce((sum, d) => sum + d.value, 0)),
    wasteSeries,
    wasteByType,
    activitySeries,
    stockValueThb: money(rows.balances.reduce((sum, b) => sum + Number(b.value_thb), 0)),
  };
}

export type OverviewSummary = ReturnType<typeof summarizeOverview>;
