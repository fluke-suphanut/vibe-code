// Pure helpers shared by the recipe screens (server and client): Thai labels, Bangkok
// datetime-local conversion, and the text for ingredient quantities and option adjustments.
import { formatQty } from "@/lib/format";
import type { BaseUnit } from "@/lib/units";

export type VersionStatus = "current" | "pending" | "retired";

/** Which versions are in use at `at`: the latest started one is current, later ones pending. */
export function versionStatuses(versions: { id: string; effective_from: string }[], at = new Date()) {
  const started = versions
    .filter((v) => new Date(v.effective_from) <= at)
    .sort((a, b) => Date.parse(b.effective_from) - Date.parse(a.effective_from));
  const current = started[0]?.id;
  return new Map<string, VersionStatus>(
    versions.map((v) => [v.id, v.id === current ? "current" : new Date(v.effective_from) > at ? "pending" : "retired"]),
  );
}

export const VERSION_STATUS_LABEL: Record<VersionStatus, string> = {
  current: "ใช้อยู่",
  pending: "รอเริ่มใช้",
  retired: "เลิกใช้แล้ว",
};

export const ADJUSTMENT_TYPE_LABEL = { add: "เพิ่ม", remove: "ไม่ใส่", replace: "เปลี่ยน" } as const;
export type AdjustmentType = keyof typeof ADJUSTMENT_TYPE_LABEL;

/** Bangkok has no daylight saving: a datetime-local value is always UTC+7. */
const BANGKOK_OFFSET_MS = 7 * 3600_000;

/** "2026-09-25T00:00" typed in Bangkok → ISO UTC timestamp; null when empty or malformed. */
export function bangkokLocalToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const ms = Date.UTC(y, mo - 1, d, h, mi) - BANGKOK_OFFSET_MS;
  const check = new Date(ms + BANGKOK_OFFSET_MS);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return new Date(ms).toISOString();
}

/** ISO timestamp → "2026-09-25T00:00" in Bangkok, for a datetime-local input. */
export function isoToBangkokLocal(iso: string | Date): string {
  return new Date(new Date(iso).getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 16);
}

/** The next Bangkok midnight after `now`, the usual start for a new recipe version. */
export function nextBangkokMidnight(now = new Date()): string {
  const local = new Date(now.getTime() + BANGKOK_OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - BANGKOK_OFFSET_MS;
  return new Date(midnight).toISOString();
}

/** "160 ก." or, when typed in a usage unit, "0.16 kg (160 ก.)". */
export function describeQty(qty: number | string, baseUnit: BaseUnit, enteredQty?: number | string | null, enteredUnit?: string | null) {
  const base = formatQty(qty, baseUnit);
  if (!enteredUnit || enteredUnit === baseUnit || enteredQty == null) return base;
  return `${formatQty(enteredQty, enteredUnit)} (${base})`;
}

type AdjItem = { name_th: string; base_unit: BaseUnit };

/** "เพิ่ม ไข่ไก่ 1 ชิ้น", "ไม่ใส่ ถั่วลิสง", "เปลี่ยน หมูสับ เป็น อกไก่ (ปริมาณเท่าเดิม)". */
export function describeAdjustment(a: {
  type: AdjustmentType;
  item: AdjItem;
  replace?: AdjItem | null;
  qty?: number | string | null;
  entered_qty?: number | string | null;
  entered_unit?: string | null;
}): string {
  if (a.type === "add") return `เพิ่ม ${a.item.name_th} ${describeQty(a.qty ?? 0, a.item.base_unit, a.entered_qty, a.entered_unit)}`;
  if (a.type === "remove") return `ไม่ใส่ ${a.item.name_th}`;
  return `เปลี่ยน ${a.item.name_th} เป็น ${a.replace?.name_th ?? "?"} (ปริมาณเท่าเดิม)`;
}
