import { FIELD_LABEL, ROLE_LABEL, SITE_TYPE_LABEL } from "./labels";

type Snapshot = Record<string, unknown> | null | undefined;

export type FieldChange = { field: string; label: string; before: string | null; after: string | null };

function show(field: string, value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? "ใช่" : "ไม่ใช่";
  if (field === "type") return SITE_TYPE_LABEL[value as "central" | "branch"] ?? String(value);
  if (Array.isArray(value)) {
    if (!value.length) return "—";
    return value.map((v) => (field === "roles" ? (ROLE_LABEL[v as keyof typeof ROLE_LABEL] ?? v) : v)).join(", ");
  }
  return String(value);
}

/**
 * The labelled fields that differ between an audit row's before and after snapshots. A create lists
 * every labelled field of `after` (before is null); a delete lists every field of `before`.
 */
export function diffFields(before: Snapshot, after: Snapshot): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const [field, label] of Object.entries(FIELD_LABEL)) {
    const b = show(field, before?.[field]);
    const a = show(field, after?.[field]);
    if (b !== a) changes.push({ field, label, before: b, after: a });
  }
  return changes;
}

/** Human name of the audited record, from whichever snapshot exists. */
export function auditSubject(before: Snapshot, after: Snapshot, fallback: string): string {
  const snap = after ?? before;
  const name = snap?.name_th;
  const code = snap?.code ?? snap?.email;
  if (typeof name === "string" && typeof code === "string") return `${name} (${code})`;
  return typeof name === "string" ? name : fallback;
}
