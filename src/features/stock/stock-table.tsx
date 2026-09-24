import Link from "next/link";
import { ItemThumb } from "@/components/thumbs";
import { Status } from "@/components/ui";
import { compareDecimals } from "@/lib/decimal";
import { formatDate, formatQty } from "@/lib/format";
import { EXPIRY_TONE, expiryLabel } from "./labels";
import type { ItemGroup } from "./group";

// One markup for every width: a table from 1024px; below that each item is a block with its
// lots stacked as labelled rows (labels from data-label), so tablets never scroll sideways.
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const num = `${cell} lg:text-right lg:whitespace-nowrap`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

export function StockTable({ items, label }: { items: ItemGroup[]; label: string }) {
  return (
    <table aria-label={label} className="block w-full border-collapse text-table tabular-nums lg:table">
      <thead className="hidden lg:table-header-group">
        <tr>
          <th className={head}>วัตถุดิบ / ล็อต</th>
          <th className={head}>ที่เก็บ</th>
          <th className={head}>รับเข้า</th>
          <th className={head}>หมดอายุ</th>
          <th className={head}>สถานะ</th>
          <th className={`${head} text-right`}>คงเหลือ</th>
          <th className={`${head} text-right`}>จอง</th>
          <th className={`${head} text-right`}>พร้อมใช้</th>
        </tr>
      </thead>
      {items.map((item) => (
        <tbody
          key={`${item.siteId}|${item.itemId}`}
          data-testid={`stock-${item.itemCode}`}
          className="mb-6 block bg-linen-card p-4 lg:mb-0 lg:table-row-group lg:bg-transparent lg:p-0"
        >
          <tr className="block border-b border-aubergine-ink pb-2 lg:table-row lg:border-0 lg:pb-0">
            <td className={`${plainCell} lg:pt-6`} colSpan={5}>
              <div className="flex items-center gap-3">
                <ItemThumb code={item.itemCode} size={40} />
                <div className="min-w-0">
                  <span className="block font-medium">{item.itemName}</span>
                  <span className="block text-ink-muted">
                    {item.itemCode} · {item.category} · {item.lotPolicy} · {item.lots.length} ล็อต
                  </span>
                </div>
              </div>
            </td>
            <td className={`${num} lg:pt-6 font-medium`} data-label="คงเหลือรวม:" data-testid="item-on-hand">
              {formatQty(item.onHand, item.baseUnit)}
            </td>
            <td className={`${num} lg:pt-6`} data-label="จอง:">
              {formatQty(item.reserved, item.baseUnit)}
            </td>
            <td className={`${num} lg:pt-6 font-medium`} data-label="พร้อมใช้รวม:" data-testid="item-available">
              {formatQty(item.available, item.baseUnit)}
              {compareDecimals(item.usable, item.available) < 0 && (
                <span className="block font-normal" data-testid="item-usable">
                  ตัดได้ {formatQty(item.usable, item.baseUnit)}
                </span>
              )}
            </td>
          </tr>
          {item.lots.map((l) => (
            <tr
              key={l.lot_id}
              data-testid={`lot-${l.lot_code}`}
              className="block border-b border-hairline-mist py-3 md:grid md:grid-cols-2 md:gap-x-8 lg:table-row lg:py-0"
            >
              <td className={`${plainCell} md:col-span-2 lg:pl-6`}>
                <Link
                  href={`/stock/lots/${l.lot_id}`}
                  className="bg-buttery-highlight px-1 font-medium text-aubergine-ink"
                  aria-label={`ประวัติล็อต ${l.lot_code}`}
                >
                  {l.lot_code}
                </Link>
              </td>
              <td className={cell} data-label="ที่เก็บ:">
                {l.location_name_th}
              </td>
              <td className={`${cell} lg:whitespace-nowrap`} data-label="รับเข้า:">
                {formatDate(l.received_at)}
              </td>
              <td className={`${cell} lg:whitespace-nowrap`} data-label="หมดอายุ:">
                {formatDate(l.expires_on)}
              </td>
              <td className={cell} data-label="สถานะ:">
                <Status tone={EXPIRY_TONE[l.expiry_status]}>{expiryLabel(l.expiry_status, l.days_to_expiry)}</Status>
              </td>
              <td className={num} data-label="คงเหลือ:">
                {formatQty(l.on_hand_qty, l.base_unit)}
              </td>
              <td className={num} data-label="จอง:">
                {formatQty(l.reserved_qty, l.base_unit)}
              </td>
              <td className={num} data-label="พร้อมใช้:">
                {formatQty(l.available_qty, l.base_unit)}
              </td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
