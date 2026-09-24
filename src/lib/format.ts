// Display formatting for Thai UI: numbers, units, money and Bangkok dates (Buddhist year).

const TZ = "Asia/Bangkok";

export const BASE_UNIT_LABEL: Record<string, string> = { g: "ก.", ml: "มล.", pc: "ชิ้น" };

const numberFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 4 });
const thbFmt = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", minimumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat("th-TH", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("th-TH", {
  timeZone: TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Accepts numbers or the decimal strings Postgres `numeric` arrives as. Strings go to Intl as
 * they are: Intl.NumberFormat formats a numeric string exactly, where Number() would round it.
 */
const formattable = (value: number | string) =>
  typeof value === "number" ? value : (value.trim() as Intl.StringNumericLiteral);

export function formatNumber(value: number | string): string {
  return numberFmt.format(formattable(value));
}

/** "1,250 ก."; `unit` is a base-unit code (g/ml/pc) or any display label such as "แผง". */
export function formatQty(value: number | string, unit: string): string {
  return `${formatNumber(value)} ${BASE_UNIT_LABEL[unit] ?? unit}`;
}

export function formatTHB(value: number | string): string {
  return thbFmt.format(formattable(value));
}

/** "24 ก.ย. 2569" for a timestamp, or for a calendar date string "YYYY-MM-DD" (taken as that day). */
export function formatDate(value: string | Date): string {
  const d =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T12:00:00+07:00`)
      : new Date(value);
  return dateFmt.format(d);
}

/** "24 ก.ย. 2569 10:00" in Bangkok time. */
export function formatDateTime(value: string | Date): string {
  return dateTimeFmt.format(new Date(value)).replace(",", "");
}
