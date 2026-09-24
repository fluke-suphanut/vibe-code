import Link from "next/link";
import { EmptyState, Status } from "@/components/ui";
import { formatDate, formatDateTime, formatTHB } from "@/lib/format";
import { PO_STATUS_LABEL, PO_STATUS_TONE } from "./labels";
import type { PoSummary } from "./queries";

// Same responsive pattern as the items table: a table from 1024px, labelled cards below.
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

export function PoStatusLabel({ status }: { status: PoSummary["status"] }) {
  return <Status tone={PO_STATUS_TONE[status]}>{PO_STATUS_LABEL[status]}</Status>;
}

export function PoTable({ pos, names, empty }: { pos: PoSummary[]; names: Map<string, string>; empty: string }) {
  if (!pos.length) return <EmptyState>{empty}</EmptyState>;
  return (
    <table className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>เลขที่ PO</th>
          <th className={head}>ผู้ขาย</th>
          <th className={head}>สถานะ</th>
          <th className={head}>เหตุผล</th>
          <th className={head}>สร้างโดย</th>
          <th className={head}>รับที่ / วันที่ต้องการ</th>
          <th className={`${head} text-right`}>ยอดรวม</th>
        </tr>
      </thead>
      <tbody className="block lg:table-row-group">
        {pos.map((po) => (
          <tr
            key={po.id}
            data-testid={`po-${po.code}`}
            className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
          >
            <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
              <Link
                href={`/purchase-orders/${po.id}`}
                className="whitespace-nowrap bg-buttery-highlight px-1 font-medium text-aubergine-ink"
              >
                {po.code}
              </Link>
              <span className="block">{po.purchase_order_lines.length} รายการ</span>
            </td>
            <td className={cell} data-label="ผู้ขาย:">
              {po.supplier.name_th}
            </td>
            <td className={`${cell} lg:whitespace-nowrap`} data-label="สถานะ:">
              <PoStatusLabel status={po.status} />
            </td>
            <td className={`${cell} md:col-span-2 lg:col-span-1 lg:max-w-64`} data-label="เหตุผล:">
              {po.reason}
            </td>
            <td className={cell} data-label="สร้างโดย:">
              {names.get(po.created_by) ?? "—"}
              <span className="block">{formatDateTime(po.created_at)}</span>
            </td>
            <td className={cell} data-label="รับที่:">
              {po.site.name_th}
              {po.expected_on && <span className="block">ต้องการ {formatDate(po.expected_on)}</span>}
            </td>
            <td className={`${cell} lg:text-right`} data-label="ยอดรวม:">
              <span className="font-medium">{formatTHB(po.total_thb)}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
