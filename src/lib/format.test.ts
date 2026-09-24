import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatQty, formatTHB } from "./format";

describe("format", () => {
  it("shows quantities with their unit label", () => {
    expect(formatQty(1250, "g")).toBe("1,250 ก.");
    expect(formatQty("8400.0000", "ml")).toBe("8,400 มล.");
    expect(formatQty(0.5, "pc")).toBe("0.5 ชิ้น");
    expect(formatQty(3, "แผง")).toBe("3 แผง");
  });

  it("formats baht", () => {
    expect(formatTHB(21.75)).toBe("฿21.75");
    expect(formatTHB("1234.5600")).toBe("฿1,234.56");
  });

  it("formats numeric strings exactly, without rounding through a JS number", () => {
    expect(Number("99999999999999.9999")).toBe(100000000000000);
    expect(formatQty("99999999999999.9999", "g")).toBe("99,999,999,999,999.9999 ก.");
    expect(formatQty("-0.5000", "g")).toBe("-0.5 ก.");
  });

  it("shows Bangkok dates in the Buddhist year", () => {
    expect(formatDate("2026-09-24")).toBe("24 ก.ย. 2569");
    // 17:00Z on the 23rd is already midnight on the 24th in Bangkok.
    expect(formatDate("2026-09-23T17:00:00Z")).toBe("24 ก.ย. 2569");
    expect(formatDateTime("2026-09-24T03:00:00Z")).toBe("24 ก.ย. 2569 10:00");
  });
});
