import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import { BASE_UNIT_LABEL, formatQty, formatTHB } from "@/lib/format";
import { unitFactor, UnitError } from "@/lib/units";
import type { SupplierPriceRow } from "./queries";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

const perBaseFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 4 });

/** "0.145 บาท / ก." — the price of one base unit, so different pack sizes compare. */
function perBase(p: SupplierPriceRow): string {
  try {
    const factor = Number(unitFactor({ base_unit: p.item.base_unit, units: p.item.item_units }, p.purchase_unit));
    return `${perBaseFmt.format(p.price_thb / factor)} บาท / ${BASE_UNIT_LABEL[p.item.base_unit]}`;
  } catch (e) {
    if (e instanceof UnitError) return "หน่วยนี้ไม่มีอัตราแปลงแล้ว";
    throw e;
  }
}

/** A supplier's agreed prices; `action` renders a per-row control (e.g. delete) for editors. */
export function PriceTable({
  prices,
  action,
}: {
  prices: SupplierPriceRow[];
  action?: (p: SupplierPriceRow) => ReactNode;
}) {
  if (!prices.length) return <EmptyState>ยังไม่มีราคาตกลงกับผู้ขายนี้</EmptyState>;
  return (
    <table className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>วัตถุดิบ</th>
          <th className={head}>หน่วยซื้อ</th>
          <th className={`${head} text-right`}>ราคาต่อหน่วยซื้อ</th>
          <th className={`${head} text-right`}>ต่อหน่วยฐาน</th>
          <th className={`${head} text-right`}>สั่งขั้นต่ำ</th>
          {action && (
            <th className={head}>
              <span className="sr-only">จัดการ</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className="block lg:table-row-group">
        {prices.map((p) => {
          const factor = p.item.item_units.find((u) => u.unit === p.purchase_unit)?.to_base;
          return (
            <tr
              key={p.id}
              data-testid={`price-${p.item.code}`}
              className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
            >
              <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                <span className="font-medium">{p.item.name_th}</span>
                <span className="block">{p.item.code}</span>
              </td>
              <td className={cell} data-label="หน่วยซื้อ:">
                {p.purchase_unit}
                {factor !== undefined && <span className="block">= {formatQty(factor, p.item.base_unit)}</span>}
              </td>
              <td className={`${cell} lg:text-right`} data-label="ราคา:">
                <span className="font-medium">{formatTHB(p.price_thb)}</span>
              </td>
              <td className={`${cell} lg:text-right`} data-label="ต่อหน่วยฐาน:">
                {perBase(p)}
              </td>
              <td className={`${cell} lg:text-right`} data-label="สั่งขั้นต่ำ:">
                {formatQty(p.min_order_qty, p.purchase_unit)}
              </td>
              {action && <td className={plainCell}>{action(p)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
