// Exact arithmetic on the decimal strings Postgres `numeric` arrives as ("1250.5000", "-3").
// JS numbers drift (1.1 + 2.2 = 3.3000000000000003) and lose digits past 2^53, which
// numeric(18,4) quantities can exceed, so totals shown in the UI are added up here instead.

type Scaled = { units: bigint; scale: number };

// BigInt(n) rather than 0n literals: tsconfig targets ES2017.
const ZERO = BigInt(0);
const TEN = BigInt(10);

const DECIMAL = /^([+-])?(\d+)(?:\.(\d*))?$/;

function parse(value: string): Scaled {
  const m = DECIMAL.exec(value.trim());
  if (!m) throw new Error(`not a decimal: ${JSON.stringify(value)}`);
  const [, sign, int, frac = ""] = m;
  const units = BigInt(int + frac);
  return { units: sign === "-" ? -units : units, scale: frac.length };
}

const rescale = (d: Scaled, scale: number) => d.units * TEN ** BigInt(scale - d.scale);

function format({ units, scale }: Scaled): string {
  const negative = units < ZERO;
  const digits = (negative ? -units : units).toString().padStart(scale + 1, "0");
  const int = digits.slice(0, digits.length - scale);
  const frac = digits.slice(digits.length - scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${int}${frac ? `.${frac}` : ""}`;
}

/** Sum of decimal strings, as a decimal string without trailing zeros ("0" for none). */
export function addDecimals(...values: string[]): string {
  const parsed = values.map(parse);
  const scale = Math.max(0, ...parsed.map((d) => d.scale));
  return format({ units: parsed.reduce((sum, d) => sum + rescale(d, scale), ZERO), scale });
}

/** -1, 0 or 1 by the sign of a decimal string. */
export function decimalSign(value: string): -1 | 0 | 1 {
  const { units } = parse(value);
  return units < ZERO ? -1 : units > ZERO ? 1 : 0;
}

/** The decimal string with its sign flipped. */
export const negateDecimal = (value: string): string => {
  const d = parse(value);
  return format({ ...d, units: -d.units });
};

/** The decimal string without its sign. */
export const absDecimal = (value: string): string => (decimalSign(value) < 0 ? negateDecimal(value) : format(parse(value)));

/** -1, 0 or 1 as a is less than, equal to or greater than b. */
export const compareDecimals = (a: string, b: string): -1 | 0 | 1 => decimalSign(addDecimals(a, negateDecimal(b)));
