import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { EXPIRY_TONE, expiryLabel, MOVEMENT_LABEL, sourceLabel } from "@/features/stock/labels";
import { getLot, getLotMovements } from "@/features/stock/queries";
import { requireUser } from "@/lib/auth";
import { absDecimal, decimalSign, negateDecimal } from "@/lib/decimal";
import { formatDate, formatDateTime, formatNumber, formatQty, formatTHB } from "@/lib/format";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const num = `${cell} lg:text-right lg:whitespace-nowrap`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

/** "+1,250 ก." / "−300 ก." from a numeric string, read by its sign rather than through Number(). */
const signed = (value: string, unit: string) => {
  const sign = decimalSign(value);
  return `${sign > 0 ? "+" : sign < 0 ? "−" : ""}${formatQty(absDecimal(value), unit)}`;
};

export default async function LotPage({ params }: PageProps<"/stock/lots/[id]">) {
  await requireUser();
  const { id } = await params;
  const lot = await getLot(id);
  if (!lot) notFound();
  const movements = await getLotMovements(lot.lot_id);
  const unit = lot.base_unit;

  // spec §6 terms for this lot; zero terms are left out so the sum reads at a glance.
  const terms = [
    ["รับเข้า (รวมยอดตั้งต้น)", lot.qty_received, 1],
    ["รับโอน", lot.qty_transferred_in, 1],
    ["คืนเข้าที่ผ่านตรวจ", lot.qty_restocked, 1],
    ["เบิก/ขาย", lot.qty_used, -1],
    ["ส่งโอน", lot.qty_transferred_out, -1],
    ["ของเสีย", lot.qty_wasted, -1],
    ["ปรับยอด", lot.qty_adjusted, 1],
    ["จอง", lot.reserved_qty, -1],
  ] as const;

  return (
    <>
      <PageHeader
        title={`ล็อต ${lot.lot_code}`}
        description={
          <>
            {lot.item_name_th} ({lot.item_code}) · {lot.site_name_th} · {lot.location_name_th}{" "}
            <Status tone={EXPIRY_TONE[lot.expiry_status]}>{expiryLabel(lot.expiry_status, lot.days_to_expiry)}</Status>
            <span className="mt-2 block">
              <TextLink href={`/stock?site=${lot.site_code}`}>กลับไปสต็อกและล็อต</TextLink>
            </span>
          </>
        }
      />

      <Section title="ยอดของล็อต">
        <div className="grid gap-8 lg:grid-cols-2">
          <Card>
            <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              {[
                ["คงเหลือ", formatQty(lot.on_hand_qty, unit)],
                ["พร้อมใช้", formatQty(lot.available_qty, unit)],
                ["รับเข้าเมื่อ", formatDateTime(lot.received_at)],
                ["วันหมดอายุ", formatDate(lot.expires_on)],
                ["ต้นทุนต่อหน่วยฐาน", `${formatNumber(lot.unit_cost_thb)} บาท ต่อ ${formatQty(1, unit)}`],
                ["มูลค่าคงเหลือ", formatTHB(lot.value_thb)],
                ["กติกาล็อต", lot.lot_policy],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-medium">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <h3 className="mb-4 font-medium">ที่มาของยอดพร้อมใช้</h3>
            <table className="w-full text-table tabular-nums" aria-label="ที่มาของยอดพร้อมใช้">
              <tbody>
                {terms
                  .filter(([, value]) => decimalSign(value) !== 0)
                  .map(([label, value, sign]) => (
                    <tr key={label} className="border-b border-hairline-mist">
                      <th scope="row" className="py-2 text-left font-normal">
                        {label}
                      </th>
                      <td className="py-2 text-right whitespace-nowrap">{signed(sign < 0 ? negateDecimal(value) : value, unit)}</td>
                    </tr>
                  ))}
                <tr>
                  <th scope="row" className="py-2 text-left font-medium">
                    พร้อมใช้
                  </th>
                  <td className="py-2 text-right font-medium whitespace-nowrap">{formatQty(lot.available_qty, unit)}</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>
      </Section>

      <Section title="ประวัติการเคลื่อนไหว">
        {movements.length === 0 ? (
          <EmptyState>ยังไม่มีรายการเคลื่อนไหวของล็อตนี้</EmptyState>
        ) : (
          <table
            aria-label="ประวัติการเคลื่อนไหว"
            className="block w-full border-collapse text-table tabular-nums lg:table"
          >
            <thead className="hidden lg:table-header-group">
              <tr>
                <th className={head}>เวลา</th>
                <th className={head}>ประเภท</th>
                <th className={`${head} text-right`}>จำนวน</th>
                <th className={`${head} text-right`}>คงเหลือหลังรายการ</th>
                <th className={`${head} text-right`}>มูลค่า</th>
                <th className={head}>อ้างอิง</th>
                <th className={head}>ผู้ทำรายการ</th>
              </tr>
            </thead>
            <tbody className="block lg:table-row-group">
              {movements.map((m) => (
                <tr
                  key={m.id}
                  data-testid={`movement-${m.id}`}
                  className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
                >
                  <td className={`${cell} lg:whitespace-nowrap`} data-label="เวลา:">
                    {formatDateTime(m.occurred_at)}
                  </td>
                  <td className={cell} data-label="ประเภท:">
                    <span className="font-medium">{MOVEMENT_LABEL[m.movement_type]}</span>
                    {m.reverses_type && (
                      <span className="block">
                        ของ{MOVEMENT_LABEL[m.reverses_type]} #{formatNumber(m.reverses_id ?? 0)}
                      </span>
                    )}
                  </td>
                  <td className={num} data-label="จำนวน:">
                    {signed(m.qty, m.base_unit)}
                  </td>
                  <td className={num} data-label="คงเหลือหลังรายการ:">
                    {formatQty(m.balance_after, m.base_unit)}
                  </td>
                  <td className={num} data-label="มูลค่า:">
                    {formatTHB(m.value_thb)}
                  </td>
                  <td className={cell} data-label="อ้างอิง:">
                    {sourceLabel(m.source_type, m.source_id)}
                    {m.note && <span className="block">{m.note}</span>}
                  </td>
                  <td className={cell} data-label="ผู้ทำรายการ:">
                    {m.actor_name ?? "ระบบ"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </>
  );
}
