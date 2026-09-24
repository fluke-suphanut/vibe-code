import { describe, expect, it } from "vitest";
import { summarizeOverview, type OverviewRows } from "./summary";

const rows: OverviewRows = {
  today: "2026-09-24",
  lots: [
    {
      lot_code: "A",
      item_name_th: "ถั่วงอก",
      site_name_th: "สาขาอารีย์",
      expiry_status: "expired",
      days_to_expiry: -1,
      available_qty: "2500",
      base_unit: "g",
      value_thb: "75",
    },
    {
      lot_code: "B",
      item_name_th: "หมูสับ",
      site_name_th: "สาขาสยาม",
      expiry_status: "near_expiry",
      days_to_expiry: 0,
      available_qty: "1200",
      base_unit: "g",
      value_thb: "174",
    },
    {
      lot_code: "C",
      item_name_th: "กะทิ",
      site_name_th: "คลังกลาง",
      expiry_status: "near_expiry",
      days_to_expiry: 2,
      available_qty: "0",
      base_unit: "ml",
      value_thb: "0",
    },
    {
      lot_code: "D",
      item_name_th: "ข้าว",
      site_name_th: "คลังกลาง",
      expiry_status: "ok",
      days_to_expiry: 200,
      available_qty: "45000",
      base_unit: "g",
      value_thb: "1980",
    },
  ],
  balances: [
    {
      item_name_th: "หมูสับ",
      site_name_th: "สาขาทองหล่อ",
      available_qty: "300",
      reorder_point: "2000",
      lot_count: 1,
      base_unit: "g",
    },
    {
      item_name_th: "กุ้ง",
      site_name_th: "สาขาทองหล่อ",
      available_qty: "1500",
      reorder_point: "1500",
      lot_count: 1,
      base_unit: "g",
    },
    {
      item_name_th: "ข้าว",
      site_name_th: "สาขาอารีย์",
      available_qty: "0",
      reorder_point: "10000",
      lot_count: 0,
      base_unit: "g",
    },
  ],
  pendingPoCount: 2,
  inTransit: [
    { transfer_code: "TR-1", qty: "10000" },
    { transfer_code: "TR-1", qty: "5000" },
    { transfer_code: "TR-2", qty: "1000" },
  ],
  waste: [
    { business_date: "2026-09-24", value_thb: "60", waste_type: "expired" },
    { business_date: "2026-09-24", value_thb: "15.5", waste_type: "damaged" },
    { business_date: "2026-09-21", value_thb: "40", waste_type: "expired" },
    { business_date: "2026-09-10", value_thb: "999", waste_type: "spoiled" },
  ],
  movements: [
    // 23:30 Bangkok on the 23rd is 16:30Z; 00:30 Bangkok on the 24th is 17:30Z on the 23rd.
    { occurred_at: "2026-09-23T16:30:00Z", qty: "500", movement_type: "transfer_in" },
    { occurred_at: "2026-09-23T17:30:00Z", qty: "-200", movement_type: "waste" },
    { occurred_at: "2026-09-24T02:00:00Z", qty: "-300", movement_type: "sale" },
    { occurred_at: "2026-09-10T02:00:00Z", qty: "999", movement_type: "receipt" },
    // Opening balances are setup, not activity.
    { occurred_at: "2026-09-20T00:00:00Z", qty: "10000", movement_type: "opening_balance" },
  ],
};

describe("summarizeOverview", () => {
  const s = summarizeOverview(rows);

  it("counts only lots that still hold stock as expired / near expiry, most urgent first", () => {
    expect(s.expiredLots).toBe(1);
    expect(s.nearExpiryLots).toBe(1);
    expect(s.attention.map((l) => l.lot_code)).toEqual(["A", "B"]);
  });

  it("flags items below the reorder point only where the site stocks them (strictly below)", () => {
    expect(s.belowReorder.map((b) => `${b.site_name_th}/${b.item_name_th}`)).toEqual(["สาขาทองหล่อ/หมูสับ"]);
  });

  it("counts pending POs and distinct transfers in transit", () => {
    expect(s.pendingPoCount).toBe(2);
    expect(s.inTransitTransfers).toBe(2);
  });

  it("sums waste over the last 7 days (today inclusive) with a daily series for the sparkline", () => {
    expect(s.wasteWeekThb).toBe(115.5);
    expect(s.wasteSeries).toEqual([
      { date: "2026-09-18", value: 0 },
      { date: "2026-09-19", value: 0 },
      { date: "2026-09-20", value: 0 },
      { date: "2026-09-21", value: 40 },
      { date: "2026-09-22", value: 0 },
      { date: "2026-09-23", value: 0 },
      { date: "2026-09-24", value: 75.5 },
    ]);
  });

  it("values stock on hand", () => {
    expect(s.stockValueThb).toBe(2229);
  });

  it("splits waste of the last 7 days by type, largest first", () => {
    expect(s.wasteByType).toEqual([
      { type: "expired", value: 100 },
      { type: "damaged", value: 15.5 },
    ]);
  });

  it("counts stock movements per Bangkok day as in / out, excluding opening balances", () => {
    expect(s.activitySeries.at(-2)).toEqual({ date: "2026-09-23", in: 1, out: 0 });
    expect(s.activitySeries.at(-1)).toEqual({ date: "2026-09-24", in: 0, out: 2 });
    expect(s.activitySeries.find((d) => d.date === "2026-09-20")).toEqual({ date: "2026-09-20", in: 0, out: 0 });
    expect(s.activitySeries).toHaveLength(7);
  });
});
