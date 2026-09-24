import Link from "next/link";
import { ItemThumb } from "@/components/thumbs";
import { EmptyState, Status } from "@/components/ui";
import { formatNumber, formatQty } from "@/lib/format";
import { describeConversion, type BaseUnit } from "@/lib/units";
import { baseUnitLabel, LOT_POLICY_LABEL, STORAGE_LABEL } from "./labels";
import type { ItemWithUnits } from "./queries";

// One markup for every width: a table from 1024px, and below that each row stacks into a
// labelled card (cell labels come from data-label), so tablets never scroll sideways.
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

export function ItemsTable({ items }: { items: ItemWithUnits[] }) {
  if (!items.length) return <EmptyState>ไม่พบวัตถุดิบที่ตรงกับการค้นหา</EmptyState>;
  return (
    <table className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>วัตถุดิบ</th>
          <th className={head}>หมวด</th>
          <th className={head}>หน่วยฐาน</th>
          <th className={head}>หน่วยแปลง</th>
          <th className={head}>กติกาล็อต</th>
          <th className={`${head} text-right`}>จุดสั่งซื้อ</th>
          <th className={`${head} text-right`}>อายุเก็บ</th>
        </tr>
      </thead>
      <tbody className="block lg:table-row-group">
        {items.map((i) => {
          const base = i.base_unit as BaseUnit;
          return (
            <tr
              key={i.id}
              data-testid={`item-${i.code}`}
              className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
            >
              <td className={`${plainCell} md:col-span-2`}>
                <div className="flex items-center gap-3">
                  <ItemThumb code={i.code} size={44} />
                  <div className="min-w-0">
                    <Link href={`/items/${i.id}`} className="bg-buttery-highlight px-1 font-medium text-aubergine-ink">
                      {i.name_th}
                    </Link>
                    <span className="block text-table">{i.code}</span>
                    {!i.is_active && <Status tone="warning">ปิดใช้งาน</Status>}
                  </div>
                </div>
              </td>
              <td className={cell} data-label="หมวด:">
                {i.category}
              </td>
              <td className={cell} data-label="หน่วยฐาน:">
                {baseUnitLabel(base)}
              </td>
              <td className={cell} data-label="หน่วยแปลง:">
                {i.item_units.length ? (
                  <ul className="inline lg:block">
                    {i.item_units.map((u) => (
                      <li key={u.id} className="lg:block">
                        {describeConversion(u.unit, u.to_base, base)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "ใช้หน่วยฐานเท่านั้น"
                )}
              </td>
              <td className={cell} data-label="กติกาล็อต:">
                <span className="font-medium">{i.lot_policy}</span>
                <span className="block text-table lg:hidden">{LOT_POLICY_LABEL[i.lot_policy].split("— ")[1]}</span>
                <span className="hidden text-table lg:block">{STORAGE_LABEL[i.storage]}</span>
              </td>
              <td className={`${cell} lg:text-right lg:whitespace-nowrap`} data-label="จุดสั่งซื้อ:">
                <span className="whitespace-nowrap lg:block">คลังกลาง {formatQty(i.reorder_point_central, base)}</span>
                <span className="px-2 lg:hidden">·</span>
                <span className="whitespace-nowrap lg:block">สาขา {formatQty(i.reorder_point_branch, base)}</span>
              </td>
              <td className={`${cell} lg:text-right lg:whitespace-nowrap`} data-label="อายุเก็บ:">
                {formatNumber(i.shelf_life_days)} วัน
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
