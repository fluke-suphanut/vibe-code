// Unit conversion, mirroring the SQL function `public.to_base(item, qty, unit)` exactly
// (supabase/migrations/*_03_items_units.sql). Every quantity is stored in the item's base unit;
// a purchase/usage unit converts through the item's conversion factor. The database is the
// authority for stock; this copy exists so forms can show "2 ลัง 12 ขวด = 16,800 มล." before
// submitting. tests/db/03-items-units.test.ts checks both give the same result for every unit.
import { formatQty } from "@/lib/format";

export const BASE_UNITS = ["g", "ml", "pc"] as const;
export type BaseUnit = (typeof BASE_UNITS)[number];

export const BASE_UNIT_NAME: Record<BaseUnit, string> = { g: "กรัม", ml: "มิลลิลิตร", pc: "ชิ้น/ฟอง/ลูก" };

export type ItemUnits = {
  base_unit: BaseUnit;
  /** Unit conversions: one `unit` holds `to_base` base units. Numbers or Postgres numeric strings. */
  units: readonly { unit: string; to_base: number | string }[];
};

/** Raised for a unit the item has no conversion for; the message is the machine code, like the SQL error. */
export class UnitError extends Error {
  readonly code = "unknown_unit";
  constructor(readonly unit: string) {
    super("unknown_unit");
    this.name = "UnitError";
  }
}

export function isBaseUnit(unit: string): unit is BaseUnit {
  return (BASE_UNITS as readonly string[]).includes(unit);
}

/** Base units in one `unit` of this item; throws UnitError when the item does not know the unit. */
export function unitFactor(item: ItemUnits, unit: string): number | string {
  if (unit === item.base_unit) return 1;
  const found = item.units.find((u) => u.unit === unit);
  if (!found) throw new UnitError(unit);
  return found.to_base;
}

/** `qty` of `unit` in the item's base unit, rounded to 4 decimals half away from zero (Postgres `round`). */
export function toBase(item: ItemUnits, qty: number | string, unit: string): number {
  const factor = unitFactor(item, unit);
  return Number(multiplyDecimal(qty, factor, 4));
}

/** "1 ลัง 12 ขวด = 8,400 มล." */
export function describeConversion(unit: string, toBaseQty: number | string, baseUnit: BaseUnit): string {
  return `1 ${unit} = ${formatQty(toBaseQty, baseUnit)}`;
}

// --- exact decimal arithmetic (numbers are floats; the database multiplies in numeric) ---

type Decimal = { digits: bigint; scale: number };

// tsconfig targets ES2017, so no bigint literals.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);

function parseDecimal(value: number | string): Decimal {
  const text =
    typeof value === "number"
      ? value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 })
      : value.trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (match[2] === "" && (match[3] ?? "") === "") || !Number.isFinite(Number(text))) {
    throw new Error("invalid_input");
  }
  const [, sign, int, frac = ""] = match;
  const digits = BigInt(`${int || "0"}${frac}`);
  return { digits: sign === "-" ? -digits : digits, scale: frac.length };
}

function multiplyDecimal(a: number | string, b: number | string, places: number): string {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  let digits = x.digits * y.digits;
  let scale = x.scale + y.scale;
  if (scale > places) {
    const divisor = TEN ** BigInt(scale - places);
    const negative = digits < ZERO;
    const abs = negative ? -digits : digits;
    let q = abs / divisor;
    if ((abs % divisor) * TWO >= divisor) q += ONE;
    digits = negative ? -q : q;
    scale = places;
  }
  const negative = digits < ZERO;
  const raw = (negative ? -digits : digits).toString().padStart(scale + 1, "0");
  const int = raw.slice(0, raw.length - scale);
  const frac = raw.slice(raw.length - scale);
  return `${negative ? "-" : ""}${int}${frac ? `.${frac}` : ""}`;
}
