import Link from "next/link";
import { formatDateTime, formatQty, formatTHB } from "@/lib/format";
import { WASTE_TYPE_LABEL } from "./labels";
import type { WasteRecord, WasteSummaryRow } from "./queries";

// Same responsive pattern as the stock table: a table from 1024px; below that each record is a
// card of labelled rows (labels from data-label), so tablets and phones never scroll sideways.
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const num = `${cell} lg:text-right lg:whitespace-nowrap`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

const isLink = (value: string) => /^https?:\/\/\S+$/i.test(value);

export function WasteTable({ records, showSite }: { records: WasteRecord[]; showSite: boolean }) {
  return (
    <table aria-label="รายการของเสีย" className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>วันที่ / เลขที่</th>
          <th className={head}>วัตถุดิบ / ล็อต</th>
          <th className={head}>ประเภท / เหตุผล</th>
          <th className={`${head} text-right`}>จำนวน</th>
          <th className={`${head} text-right`}>มูลค่า</th>
          <th className={head}>ผู้บันทึก</th>
        </tr>
      </thead>
      <tbody className="block lg:table-row-group">
        {records.map((r) => (
          <tr
            key={r.id}
            data-testid={`waste-${r.code}`}
            className="mb-4 block bg-linen-card p-4 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
          >
            <td className={plainCell}>
              <span className="block font-medium">{r.code}</span>
              <span className="block">{formatDateTime(r.recorded_at)}</span>
            </td>
            <td className={plainCell}>
              <span className="block font-medium">{r.item_name_th}</span>
              <span className="block">
                <Link href={`/stock/lots/${r.lot_id}`} className="bg-buttery-highlight px-1 text-aubergine-ink">
                  {r.lot_code}
                </Link>{" "}
                · {showSite ? `${r.site_name_th} · ` : ""}
                {r.location_name_th}
              </span>
            </td>
            <td className={plainCell}>
              <span className="block font-medium">{WASTE_TYPE_LABEL[r.waste_type]}</span>
              <span className="block">{r.reason}</span>
              {r.source_type !== "manual" && r.source_id && <span className="block">อ้างอิง {r.source_id}</span>}
              {r.evidence && (
                <span className="block">
                  หลักฐาน:{" "}
                  {isLink(r.evidence) ? (
                    <a
                      href={r.evidence}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-buttery-highlight px-1 text-aubergine-ink"
                    >
                      เปิดลิงก์
                    </a>
                  ) : (
                    r.evidence
                  )}
                </span>
              )}
            </td>
            <td className={num} data-label="จำนวน:" data-testid="waste-qty">
              {formatQty(r.qty, r.base_unit)}
              {r.entered_qty && r.entered_unit && (
                <span className="ml-1 lg:ml-0 lg:block">({formatQty(r.entered_qty, r.entered_unit)})</span>
              )}
            </td>
            <td className={num} data-label="มูลค่า:" data-testid="waste-value">
              {formatTHB(r.value_thb)}
            </td>
            <td className={cell} data-label="ผู้บันทึก:">
              {r.recorded_by_name ?? "-"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function WasteSummary({ rows, totalThb, count }: { rows: WasteSummaryRow[]; totalThb: string; count: number }) {
  const th = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";
  const td = "border-b border-hairline-mist px-3 py-3";
  return (
    <table aria-label="สรุปของเสียตามประเภท" className="w-full max-w-2xl border-collapse text-table tabular-nums">
      <thead>
        <tr>
          <th className={th}>ประเภท</th>
          <th className={`${th} text-right`}>รายการ</th>
          <th className={`${th} text-right`}>มูลค่า</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.type} data-testid={`waste-type-${r.type}`}>
            <td className={td}>{WASTE_TYPE_LABEL[r.type]}</td>
            <td className={`${td} text-right`}>{r.count}</td>
            <td className={`${td} text-right`}>{formatTHB(r.valueThb)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-medium">
          <td className={td}>รวม</td>
          <td className={`${td} text-right`}>{count}</td>
          <td className={`${td} text-right`} data-testid="waste-total">
            {formatTHB(totalThb)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
