import { EmptyState, Table, Th } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { auditSubject, diffFields } from "./audit";
import { ACTION_LABEL, ENTITY_LABEL } from "./labels";
import type { AuditRow } from "./queries";
import { Cell, stackedTable } from "./stacked";

/** Settings change history: who, when, what, why, and each field's before → after. */
export function AuditTable({ rows, showSubject = true }: { rows: AuditRow[]; showSubject?: boolean }) {
  if (!rows.length) return <EmptyState>ยังไม่มีประวัติการแก้ไข</EmptyState>;
  return (
    <Table data-testid="audit-table" className={stackedTable}>
      <thead>
        <tr>
          <Th>เวลา</Th>
          <Th>ผู้ทำ</Th>
          {showSubject && <Th>รายการ</Th>}
          <Th>การกระทำ</Th>
          <Th>เหตุผล</Th>
          <Th>การเปลี่ยนแปลง</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <Cell label="เวลา" className="whitespace-nowrap">{formatDateTime(r.at)}</Cell>
            <Cell label="ผู้ทำ">{r.actor?.name_th ?? "ระบบ"}</Cell>
            {showSubject && (
              <Cell label="รายการ">
                {ENTITY_LABEL[r.entity] ?? r.entity}: {auditSubject(r.before, r.after, r.entity_id ?? "")}
              </Cell>
            )}
            <Cell label="การกระทำ">{ACTION_LABEL[r.action] ?? r.action}</Cell>
            <Cell label="เหตุผล">{r.reason ?? "—"}</Cell>
            <Cell label="การเปลี่ยนแปลง">
              <ul className="space-y-1">
                {diffFields(r.before, r.after).map((c) => (
                  <li key={c.field}>
                    <span className="font-medium">{c.label}:</span>{" "}
                    {r.action === "create" ? c.after : r.action === "delete" ? c.before : `${c.before ?? "—"} → ${c.after ?? "—"}`}
                  </li>
                ))}
              </ul>
            </Cell>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
