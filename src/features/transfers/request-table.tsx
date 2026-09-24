import Link from "next/link";
import { EmptyState, Status } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  REQUEST_STATUS_LABEL,
  REQUEST_STATUS_TONE,
  TRANSFER_STATUS_LABEL,
  TRANSFER_STATUS_TONE,
  type RequestStatus,
  type TransferStatus,
} from "./labels";
import type { Request } from "./queries";

// Same responsive pattern as the PO table: a table from 1024px, labelled cards below.
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";
const link = "whitespace-nowrap bg-buttery-highlight px-1 font-medium text-aubergine-ink";

export function RequestStatusLabel({ status }: { status: RequestStatus }) {
  return <Status tone={REQUEST_STATUS_TONE[status]}>{REQUEST_STATUS_LABEL[status]}</Status>;
}

export function TransferStatusLabel({ status }: { status: TransferStatus }) {
  return <Status tone={TRANSFER_STATUS_TONE[status]}>{TRANSFER_STATUS_LABEL[status]}</Status>;
}

export function RequestTable({
  requests,
  label,
  empty,
  userName,
  siteName,
}: {
  requests: Request[];
  label: string;
  empty: string;
  userName: (id: string | null) => string;
  siteName: (id: string) => string;
}) {
  if (!requests.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <table aria-label={label} className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>เลขที่คำขอ</th>
          <th className={head}>สาขา</th>
          <th className={head}>สถานะ</th>
          <th className={head}>ขอโดย</th>
          <th className={head}>ต้องการภายใน</th>
          <th className={head}>ใบโอน</th>
        </tr>
      </thead>
      <tbody className="block lg:table-row-group">
        {requests.map((r) => (
          <tr
            key={r.id}
            data-testid={`request-${r.code}`}
            className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
          >
            <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
              <Link href={`/transfers/requests/${r.id}`} className={link}>
                {r.code}
              </Link>
              <span className="block">{r.lines.length} รายการ</span>
            </td>
            <td className={cell} data-label="สาขา:">
              {siteName(r.site_id)}
            </td>
            <td className={`${cell} lg:whitespace-nowrap`} data-label="สถานะ:">
              <RequestStatusLabel status={r.status} />
            </td>
            <td className={cell} data-label="ขอโดย:">
              {userName(r.requested_by)}
              <span className="block">{formatDateTime(r.requested_at)}</span>
            </td>
            <td className={cell} data-label="ต้องการภายใน:">
              {r.needed_on ? formatDate(r.needed_on) : "ไม่ระบุ"}
            </td>
            <td className={cell} data-label="ใบโอน:">
              {r.transfer ? (
                <Link href={`/transfers/shipments/${r.transfer.id}`} className={link}>
                  {r.transfer.code}
                </Link>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
