import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ButtonLink, Card, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { PURCHASING_READERS } from "@/features/purchasing/labels";
import { DecidePoForms, SendPoForm, SubmitPoForm } from "@/features/purchasing/po-actions";
import { PoStatusLabel } from "@/features/purchasing/po-table";
import { getPurchaseOrder, getPurchasingSettings, getSupplier, poActorNames } from "@/features/purchasing/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime, formatNumber, formatQty, formatTHB } from "@/lib/format";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PurchaseOrderPage({ params, searchParams }: PageProps<"/purchase-orders/[id]">) {
  const user = await requireUser();
  if (!hasAnyRole(user, PURCHASING_READERS)) notFound();
  const { id } = await params;
  const query = await searchParams;
  const po = await getPurchaseOrder(id);
  if (!po) notFound();
  const [names, supplier, settings] = await Promise.all([
    poActorNames(),
    getSupplier(po.supplier_id),
    getPurchasingSettings(),
  ]);
  const name = (userId: string | null) => (userId ? (names.get(userId) ?? "—") : "—");

  const isPurchaser = hasAnyRole(user, ["purchasing_manager"]);
  const isApprover = hasAnyRole(user, ["approver"]);
  const isOwn = settings.separation_of_duties && [po.created_by, po.updated_by, po.submitted_by].includes(user.id);
  const listPrice = (itemId: string, unit: string) =>
    supplier?.supplier_prices.find((p) => p.item_id === itemId && p.purchase_unit === unit);

  const done = one(query.done);
  const DONE: Record<string, string> = {
    saved: "บันทึกร่างแล้ว",
    submitted: "ส่งอนุมัติแล้ว",
    saved_submitted: "บันทึกและส่งอนุมัติแล้ว",
    approved: "อนุมัติ PO แล้ว",
    rejected: "ปฏิเสธ PO แล้ว",
    sent: "บันทึกการส่ง PO ให้ผู้ขายแล้ว",
  };
  const doneNotice =
    done === "submit_failed" ? (
      <Notice tone="critical">
        บันทึกร่างแล้ว แต่ส่งอนุมัติไม่สำเร็จ: {errorMessage({ message: one(query.error) })}
      </Notice>
    ) : DONE[done] ? (
      <Notice>{DONE[done]}</Notice>
    ) : null;

  const history: { label: string; who: string; at: string; detail?: string | null }[] = [
    { label: "สร้าง", who: name(po.created_by), at: po.created_at },
  ];
  if (po.updated_at !== po.created_at)
    history.push({ label: "แก้ไขล่าสุด", who: name(po.updated_by), at: po.updated_at });
  if (po.rejected_at)
    history.push({ label: "ปฏิเสธ", who: name(po.rejected_by), at: po.rejected_at, detail: po.rejection_reason });
  if (po.submitted_at) history.push({ label: "ส่งอนุมัติ", who: name(po.submitted_by), at: po.submitted_at });
  if (po.approved_at)
    history.push({ label: "อนุมัติ", who: name(po.approved_by), at: po.approved_at, detail: po.approval_note });
  if (po.sent_at) history.push({ label: "ส่งผู้ขาย", who: name(po.sent_by), at: po.sent_at });
  history.sort((a, b) => a.at.localeCompare(b.at));

  const summary: [string, ReactNode][] = [
    [
      "ผู้ขาย",
      <>
        {po.supplier.name_th} ({po.supplier.code})
        <span className="block text-table">
          {po.supplier.contact ?? "ไม่มีข้อมูลติดต่อ"} · ส่งของภายใน {formatNumber(po.supplier.lead_time_days)} วัน
        </span>
      </>,
    ],
    ["รับที่", po.site.name_th],
    ["วันที่ต้องการรับ", po.expected_on ? formatDate(po.expected_on) : "ไม่ระบุ"],
    ["สร้างโดย", `${name(po.created_by)} · ${formatDateTime(po.created_at)}`],
  ];

  let actions: ReactNode = null;
  if (po.status === "draft" && isPurchaser) {
    actions = (
      <div className="flex flex-wrap items-start gap-4">
        <SubmitPoForm id={po.id} />
        <ButtonLink href={`/purchase-orders/${po.id}/edit`} variant="secondary">
          แก้ไขร่าง
        </ButtonLink>
      </div>
    );
  } else if (po.status === "rejected" && isPurchaser) {
    actions = <ButtonLink href={`/purchase-orders/${po.id}/edit`}>แก้ไขและส่งใหม่</ButtonLink>;
  } else if (po.status === "pending_approval" && isApprover) {
    actions = isOwn ? (
      <Notice tone="warning">
        คุณเป็นผู้สร้าง แก้ไข หรือส่งอนุมัติ PO นี้เอง จึงอนุมัติหรือปฏิเสธไม่ได้ ต้องให้ผู้อนุมัติคนอื่นตัดสิน
      </Notice>
    ) : (
      <DecidePoForms id={po.id} />
    );
  } else if (po.status === "pending_approval") {
    actions = <p>รอผู้อนุมัติ</p>;
  } else if (po.status === "approved" && isPurchaser) {
    actions = <SendPoForm id={po.id} supplierName={po.supplier.name_th} />;
  } else if (po.status === "approved") {
    actions = <p>อนุมัติแล้ว รอผู้จัดซื้อส่งให้ผู้ขาย</p>;
  }

  return (
    <>
      <PageHeader
        title={po.code}
        description={
          <>
            <PoStatusLabel status={po.status} /> · {po.supplier.name_th}
            <span className="mt-2 block">
              <TextLink href="/purchase-orders">กลับไปรายการใบสั่งซื้อ</TextLink>
            </span>
          </>
        }
      />
      {doneNotice}
      {po.status === "rejected" && (
        <Notice tone="critical">
          ถูกปฏิเสธโดย {name(po.rejected_by)} · {formatDateTime(po.rejected_at!)}: {po.rejection_reason}
        </Notice>
      )}
      {po.status === "draft" && po.rejected_at && (
        <Notice tone="warning">ถูกปฏิเสธครั้งก่อน: {po.rejection_reason}</Notice>
      )}

      <Section title="สรุปสำหรับการอนุมัติ">
        <Card>
          <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
            <div>
              <h3 className="mb-2 font-medium">เหตุผลการสั่งซื้อ</h3>
              <p className="mb-6" data-testid="po-reason">
                {po.reason}
              </p>
              <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2">
                {summary.map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-medium">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="md:text-right">
              <p className="font-medium">ยอดรวม (ไม่รวมภาษีและค่าส่ง)</p>
              <p className="text-heading-sm tabular-nums" data-testid="po-total">
                {formatTHB(po.total_thb)}
              </p>
              <p className="text-table">{po.purchase_order_lines.length} รายการ</p>
            </div>
          </div>
        </Card>
      </Section>

      <Section title="รายการสั่งซื้อ">
        <table className="block w-full border-collapse text-table tabular-nums lg:table">
          <thead className="hidden lg:table-header-group">
            <tr>
              <th className={head}>วัตถุดิบ</th>
              <th className={`${head} text-right`}>จำนวน</th>
              <th className={`${head} text-right`}>เป็นหน่วยฐาน</th>
              <th className={`${head} text-right`}>ราคาต่อหน่วย</th>
              <th className={head}>เทียบราคาตกลง</th>
              <th className={`${head} text-right`}>จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {po.purchase_order_lines.map((l) => {
              const list = listPrice(l.item_id, l.purchase_unit);
              const diff = list ? l.unit_price_thb - list.price_thb : 0;
              return (
                <tr
                  key={l.id}
                  data-testid={`po-line-${l.item.code}`}
                  className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
                >
                  <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                    <span className="font-medium">{l.item.name_th}</span>
                    <span className="block">{l.item.code}</span>
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="จำนวน:">
                    {formatQty(l.qty, l.purchase_unit)}
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="เป็นหน่วยฐาน:">
                    {formatQty(l.qty_base, l.item.base_unit)}
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="ราคาต่อหน่วย:">
                    {formatTHB(l.unit_price_thb)} / {l.purchase_unit}
                  </td>
                  <td className={cell} data-label="ราคาตกลง:">
                    {!list ? (
                      <Status tone="warning">ไม่มีราคาตกลง</Status>
                    ) : diff > 0 ? (
                      <Status tone="warning">
                        สูงกว่าราคาตกลง {formatTHB(list.price_thb)} อยู่ {formatTHB(diff)}
                      </Status>
                    ) : diff < 0 ? (
                      `ต่ำกว่าราคาตกลง ${formatTHB(list.price_thb)}`
                    ) : (
                      "ตามราคาตกลง"
                    )}
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="จำนวนเงิน:">
                    <span className="font-medium">{formatTHB(l.amount_thb ?? 0)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="block lg:table-footer-group">
            <tr className="block lg:table-row">
              <td colSpan={5} className="hidden px-3 py-3 text-right font-medium lg:table-cell">
                ยอดรวม
              </td>
              <td className="block py-3 text-right font-medium lg:table-cell lg:px-3">
                <span className="lg:hidden">ยอดรวม </span>
                {formatTHB(po.total_thb)}
              </td>
            </tr>
          </tfoot>
        </table>
      </Section>

      {actions && (
        <Section title="ดำเนินการ">
          <Card>{actions}</Card>
        </Section>
      )}

      <Section title="ประวัติ">
        <ol className="space-y-3" aria-label="ประวัติ PO">
          {history.map((h) => (
            <li key={`${h.label}-${h.at}`} className="border-l-2 border-hairline-mist pl-4">
              <span className="font-medium">{h.label}</span> · {h.who} · {formatDateTime(h.at)}
              {h.detail && <span className="block">{h.detail}</span>}
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
