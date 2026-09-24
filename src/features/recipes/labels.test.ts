import { describe, expect, it } from "vitest";
import {
  bangkokLocalToIso,
  describeAdjustment,
  describeQty,
  isoToBangkokLocal,
  nextBangkokMidnight,
  versionStatuses,
} from "./labels";

describe("recipe labels", () => {
  it("S10: 24 ก.ย. 2569 00:00 Bangkok is 2026-09-23T17:00Z, and back", () => {
    expect(bangkokLocalToIso("2026-09-24T00:00")).toBe("2026-09-23T17:00:00.000Z");
    expect(isoToBangkokLocal("2026-09-23T17:00:00Z")).toBe("2026-09-24T00:00");
    expect(bangkokLocalToIso("")).toBeNull();
    expect(bangkokLocalToIso("2026-02-30T00:00")).toBeNull();
    expect(bangkokLocalToIso("2026-09-24T24:00")).toBeNull();
  });

  it("next Bangkok midnight", () => {
    expect(nextBangkokMidnight(new Date("2026-09-24T03:00:00Z"))).toBe("2026-09-24T17:00:00.000Z");
    expect(nextBangkokMidnight(new Date("2026-09-23T17:00:00Z"))).toBe("2026-09-24T17:00:00.000Z");
    expect(nextBangkokMidnight(new Date("2026-09-23T16:59:00Z"))).toBe("2026-09-23T17:00:00.000Z");
  });

  it("quantities show the typed usage unit and the base amount", () => {
    expect(describeQty(160, "g")).toBe("160 ก.");
    expect(describeQty(160, "g", 160, "g")).toBe("160 ก.");
    expect(describeQty(160, "g", 0.16, "kg")).toBe("0.16 kg (160 ก.)");
  });

  it("adjustments read as Thai sentences", () => {
    const egg = { name_th: "ไข่ไก่", base_unit: "pc" as const };
    const pork = { name_th: "หมูสับ", base_unit: "g" as const };
    const chicken = { name_th: "อกไก่", base_unit: "g" as const };
    expect(describeAdjustment({ type: "add", item: egg, qty: 1, entered_qty: 1, entered_unit: "pc" })).toBe(
      "เพิ่ม ไข่ไก่ 1 ชิ้น",
    );
    expect(describeAdjustment({ type: "remove", item: pork })).toBe("ไม่ใส่ หมูสับ");
    expect(describeAdjustment({ type: "replace", item: pork, replace: chicken })).toBe(
      "เปลี่ยน หมูสับ เป็น อกไก่ (ปริมาณเท่าเดิม)",
    );
  });

  it("S10: the latest started version is current, later ones pending, earlier ones retired", () => {
    const versions = [
      { id: "v1", effective_from: "2026-01-01T00:00:00Z" },
      { id: "v2", effective_from: "2026-09-23T17:00:00Z" },
      { id: "v3", effective_from: "2026-10-01T00:00:00Z" },
    ];
    expect([...versionStatuses(versions, new Date("2026-09-23T16:50:00Z"))]).toEqual([
      ["v1", "current"],
      ["v2", "pending"],
      ["v3", "pending"],
    ]);
    expect([...versionStatuses(versions, new Date("2026-09-24T03:00:00Z"))]).toEqual([
      ["v1", "retired"],
      ["v2", "current"],
      ["v3", "pending"],
    ]);
  });
});
