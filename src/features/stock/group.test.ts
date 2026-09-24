import { describe, expect, it } from "vitest";
import { groupLots } from "./group";
import type { LotBalance } from "./queries";

const lot = (code: string, qty: Partial<Record<"on_hand_qty" | "reserved_qty" | "available_qty" | "usable_qty", string>>) =>
  ({
    site_id: "s1",
    site_code: "CW",
    site_name_th: "คลังกลาง",
    item_id: "i1",
    item_code: "PORK",
    item_name_th: "หมู",
    category: "เนื้อสัตว์",
    base_unit: "g",
    lot_policy: "FEFO",
    lot_id: code,
    lot_code: code,
    expires_on: "2026-09-30",
    received_at: `2026-09-19T0${code.length}:00:00Z`,
    on_hand_qty: "0",
    reserved_qty: "0",
    available_qty: "0",
    usable_qty: "0",
    ...qty,
  }) as LotBalance;

describe("groupLots", () => {
  it("sums item totals exactly from numeric strings", () => {
    const [site] = groupLots([
      lot("A", { on_hand_qty: "1.1000", available_qty: "1.1000", usable_qty: "1.1000" }),
      lot("BB", { on_hand_qty: "2.2000", reserved_qty: "0.2000", available_qty: "2.0000", usable_qty: "0" }),
    ]);
    expect(site.items).toHaveLength(1);
    expect(site.items[0]).toMatchObject({ onHand: "3.3", reserved: "0.2", available: "3.1", usable: "1.1" });
  });

  it("keeps totals beyond 2^53 to the last digit", () => {
    const [site] = groupLots([
      lot("A", { on_hand_qty: "99999999999999.9999" }),
      lot("BB", { on_hand_qty: "0.0001" }),
    ]);
    expect(site.items[0].onHand).toBe("100000000000000");
  });
});
