import { describe, expect, it } from "vitest";
import { absDecimal, addDecimals, compareDecimals, decimalSign, negateDecimal } from "./decimal";

describe("decimal", () => {
  it("adds numeric strings exactly, where JS numbers drift", () => {
    expect(1.1 + 2.2).not.toBe(3.3);
    expect(addDecimals("1.1", "2.2")).toBe("3.3");
    expect(addDecimals("0.1000", "0.2000", "0.0001")).toBe("0.3001");
    expect(addDecimals("1250.0000", "-1250.0000")).toBe("0");
    expect(addDecimals()).toBe("0");
    expect(addDecimals("-0.5", "0.25")).toBe("-0.25");
  });

  it("keeps every digit of numeric(18,4) values beyond 2^53", () => {
    expect(Number("99999999999999.9999")).toBe(100000000000000);
    expect(addDecimals("99999999999999.9999", "0")).toBe("99999999999999.9999");
    expect(addDecimals("99999999999999.9999", "0.0001")).toBe("100000000000000");
  });

  it("reads signs and compares without converting to numbers", () => {
    expect(decimalSign("-0.0001")).toBe(-1);
    expect(decimalSign("0.0000")).toBe(0);
    expect(decimalSign("+3")).toBe(1);
    expect(negateDecimal("12.5000")).toBe("-12.5");
    expect(negateDecimal("0")).toBe("0");
    expect(absDecimal("-7.25")).toBe("7.25");
    expect(compareDecimals("99999999999999.9998", "99999999999999.9999")).toBe(-1);
    expect(compareDecimals("3.30", "3.3")).toBe(0);
  });

  it("refuses strings that are not decimals", () => {
    expect(() => addDecimals("1e3")).toThrow("not a decimal");
    expect(() => addDecimals("")).toThrow("not a decimal");
  });
});
