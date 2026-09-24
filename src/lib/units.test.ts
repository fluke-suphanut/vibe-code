import { describe, expect, it } from "vitest";
import { errorMessage } from "./errors";
import { describeConversion, toBase, UnitError, type ItemUnits } from "./units";

const fishSauce: ItemUnits = {
  base_unit: "ml",
  units: [
    { unit: "ขวด 700 มล.", to_base: 700 },
    { unit: "ลัง 12 ขวด", to_base: "8400.0000" },
  ],
};
const egg: ItemUnits = { base_unit: "pc", units: [{ unit: "แผง", to_base: 30 }] };

describe("toBase (TS mirror of SQL to_base)", () => {
  it("03: one case of 12 fish-sauce bottles is 8400 ml", () => {
    expect(toBase(fishSauce, 1, "ลัง 12 ขวด")).toBe(8400);
    expect(toBase(fishSauce, "2", "ลัง 12 ขวด")).toBe(16800);
  });

  it("03: one tray of eggs is 30 pieces", () => {
    expect(toBase(egg, 1, "แผง")).toBe(30);
    expect(toBase(egg, 3, "แผง")).toBe(90);
  });

  it("the base unit converts at 1", () => {
    expect(toBase(fishSauce, 250, "ml")).toBe(250);
  });

  it("03: an unknown unit is an error, not zero", () => {
    expect(() => toBase(fishSauce, 1, "แผง")).toThrow(UnitError);
    expect(() => toBase(fishSauce, 1, "g")).toThrow("unknown_unit");
    expect(() => toBase(egg, 1, "kg")).toThrow("unknown_unit");
  });

  it("multiplies exactly and rounds to 4 decimals half away from zero, like Postgres numeric", () => {
    expect(toBase({ base_unit: "g", units: [{ unit: "x", to_base: "0.1" }] }, 3, "x")).toBe(0.3);
    expect(toBase({ base_unit: "g", units: [{ unit: "x", to_base: "0.0001" }] }, "0.5", "x")).toBe(0.0001);
    expect(toBase({ base_unit: "g", units: [{ unit: "x", to_base: "0.0001" }] }, "-0.5", "x")).toBe(-0.0001);
    expect(toBase({ base_unit: "g", units: [{ unit: "x", to_base: 1000 }] }, 1.23456, "x")).toBe(1234.56);
  });

  it("the unknown-unit error has a Thai message", () => {
    expect(errorMessage(new UnitError("x"))).toBe("หน่วยนี้ไม่มีอัตราแปลงสำหรับวัตถุดิบนี้");
  });

  it("describes a conversion with the base unit label", () => {
    expect(describeConversion("ลัง 12 ขวด", "8400.0000", "ml")).toBe("1 ลัง 12 ขวด = 8,400 มล.");
    expect(describeConversion("แผง", 30, "pc")).toBe("1 แผง = 30 ชิ้น");
  });
});
