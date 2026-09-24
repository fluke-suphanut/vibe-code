import { describe, expect, it } from "vitest";
import { summarizeOverview, type OverviewRows } from "./summary";

const rows: OverviewRows = {
  today: "2026-09-24",
  expiredLotCount: 3,
  nearExpiryLotCount: 8,
  attention: [
    {
      lot_code: "B",
      item_code: "PORK-MINCED",
      item_name_th: "หมูสับ",
      site_name_th: "สาขาสยาม",
      expiry_status: "near_expiry",
      days_to_expiry: 0,
      available_qty: "1200",
      base_unit: "g",
    },
    {
      lot_code: "A",
      item_code: "BEAN-SPROUT",
      item_name_th: "ถั่วงอก",
      site_name_th: "สาขาอารีย์",
      expiry_status: "expired",
      days_to_expiry: -1,
      available_qty: "2500",
      base_unit: "g",
    },
  ],
  balances: [
    {
      item_name_th: "หมูสับ",
      site_name_th: "สาขาทองหล่อ",
      available_qty: "300",
      reorder_point: "2000",
      base_unit: "g",
      value_thb: "43.5",
    },
    {
      item_name_th: "กุ้ง",
      site_name_th: "สาขาทองหล่อ",
      available_qty: "1500",
      reorder_point: "1500",
      base_unit: "g",
      value_thb: "480",
    },
    // Held before and now completely out: the most urgent reorder of all.
    {
      item_name_th: "ข้าว",
      site_name_th: "สาขาอารีย์",
      available_qty: "0",
      reorder_point: "10000",
      base_unit: "g",
      value_thb: "0",
    },
    // Fully reserved but still on hand: counts toward stock value.
    {
      item_name_th: "กะทิ",
      site_name_th: "คลังกลาง",
      available_qty: "0",
      reorder_point: null,
      base_unit: "ml",
      value_thb: "696",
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
  activity: [
    { date: "2026-09-23", in: 1, out: 0 },
    { date: "2026-09-24", in: 0, out: 2 },
  ],
};

describe("summarizeOverview", () => {
  const s = summarizeOverview(rows);

  it("uses the server-side lot counts and lists attention lots most urgent first", () => {
    expect(s.expiredLots).toBe(3);
    expect(s.nearExpiryLots).toBe(8);
    expect(s.attention.map((l) => l.lot_code)).toEqual(["A", "B"]);
  });

  it("flags items strictly below the reorder point, including ones that ran out, emptiest first", () => {
    expect(s.belowReorder.map((b) => `${b.site_name_th}/${b.item_name_th}`)).toEqual([
      "สาขาอารีย์/ข้าว",
      "สาขาทองหล่อ/หมูสับ",
    ]);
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

  it("values everything on hand, reserved stock included", () => {
    expect(s.stockValueThb).toBe(1219.5);
  });

  it("splits waste of the last 7 days by type, largest first", () => {
    expect(s.wasteByType).toEqual([
      { type: "expired", value: 100 },
      { type: "damaged", value: 15.5 },
    ]);
  });

  it("fills the 7-day activity series from per-day counts, zero where there were none", () => {
    expect(s.activitySeries).toHaveLength(7);
    expect(s.activitySeries.at(-2)).toEqual({ date: "2026-09-23", in: 1, out: 0 });
    expect(s.activitySeries.at(-1)).toEqual({ date: "2026-09-24", in: 0, out: 2 });
    expect(s.activitySeries[0]).toEqual({ date: "2026-09-18", in: 0, out: 0 });
  });
});
