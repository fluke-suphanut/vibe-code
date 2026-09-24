import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ButtonLink, Card, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { ApproveRequestForm, RejectRequestForm, ShipForm } from "@/features/transfers/forms";
import { WAREHOUSE_ROLES } from "@/features/transfers/labels";
import { directory, getRequest, pickPreview, type PickPreviewRow } from "@/features/transfers/queries";
import { RequestStatusLabel } from "@/features/transfers/request-table";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatQty } from "@/lib/format";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";
const row =
  "mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const DONE: Record<string, string> = {
  submitted: "ส่งคำขอเติมถึงคลังกลางแล้ว",
  approved: "อนุมัติคำขอแล้ว",
  rejected: "ปฏิเสธคำขอแล้ว",
};

export default async function RequestPage({ params, searchParams }: PageProps<"/transfers/requests/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const done = one((await searchParams).done);
  const rq = await getRequest(id);
  if (!rq) notFound();
  const isWarehouse = hasAnyRole(user, WAREHOUSE_ROLES) && user.sites.some((s) => s.id === rq.from_site_id);
  const open = rq.status === "submitted" || rq.status === "approved";
  const [names, preview] = await Promise.all([
    directory(),
    isWarehouse && open ? pickPreview(rq.id) : Promise.resolve([] as PickPreviewRow[]),
  ]);
  const short = preview.filter((p) => p.is_short);
  const itemOf = new Map(rq.lines.map((l) => [l.item_id, l.item]));

  const summary: [string, ReactNode][] = [
    ["สาขา", names.site(rq.site_id)],
    ["ส่งจาก", names.site(rq.from_site_id)],
    ["ขอโดย", `${names.user(rq.requested_by)} · ${formatDateTime(rq.requested_at)}`],
    ["ต้องการภายใน", rq.needed_on ? formatDate(rq.needed_on) : "ไม่ระบุ"],
  ];
  if (rq.approved_at) summary.push(["อนุมัติโดย", `${names.user(rq.approved_by)} · ${formatDateTime(rq.approved_at)}`]);

  let actions: ReactNode = null;
  if (rq.status === "submitted" && isWarehouse) {
    actions = (
      <div className="grid gap-12 lg:grid-cols-[2fr_1fr]">
        <ApproveRequestForm
          id={rq.id}
          lines={rq.lines.map((l) => ({
            itemId: l.item_id,
            code: l.item.code,
            name: l.item.name_th,
            baseUnit: l.item.base_unit,
            qty: l.qty_requested,
          }))}
        />
        <RejectRequestForm id={rq.id} />
      </div>
    );
  } else if (rq.status === "approved" && isWarehouse) {
    actions = (
      <div className="grid gap-12 lg:grid-cols-[2fr_1fr]">
        <div>
          {short.length > 0 && (
            <Notice tone="critical">
              สต็อกคลังกลางไม่พอสำหรับ {short.map((s) => itemOf.get(s.item_id)?.name_th).join(", ")} จึงยังส่งไม่ได้
              ปฏิเสธคำขอแล้วให้สาขาขอใหม่ตามยอดที่มี
            </Notice>
          )}
          <ShipForm id={rq.id} code={rq.code} disabled={short.length > 0} />
        </div>
        <RejectRequestForm id={rq.id} />
      </div>
    );
  } else if (rq.status === "submitted") {
    actions = <p>รอคลังกลางอนุมัติ</p>;
  } else if (rq.status === "approved") {
    actions = <p>อนุมัติแล้ว รอคลังกลางจัดของและส่ง</p>;
  } else if (rq.transfer) {
    actions = (
      <ButtonLink href={`/transfers/shipments/${rq.transfer.id}`} variant="secondary">
        ดูใบโอน {rq.transfer.code}
      </ButtonLink>
    );
  }

  const history: { label: string; who: string; at: string; detail?: string | null }[] = [
    { label: "ขอเติม", who: names.user(rq.requested_by), at: rq.requested_at, detail: rq.note },
  ];
  if (rq.approved_at)
    history.push({ label: "อนุมัติ", who: names.user(rq.approved_by), at: rq.approved_at, detail: rq.approval_note });
  if (rq.rejected_at)
    history.push({ label: "ปฏิเสธ", who: names.user(rq.rejected_by), at: rq.rejected_at, detail: rq.rejection_reason });

  return (
    <>
      <PageHeader
        title={rq.code}
        description={
          <>
            <RequestStatusLabel status={rq.status} /> · {names.site(rq.site_id)}
            <span className="mt-2 block">
              <TextLink href="/transfers">กลับไปเติมสาขา</TextLink>
            </span>
          </>
        }
      />
      {DONE[done] && <Notice>{DONE[done]}</Notice>}
      {rq.status === "rejected" && (
        <Notice tone="critical">
          ถูกปฏิเสธโดย {names.user(rq.rejected_by)} · {formatDateTime(rq.rejected_at!)}: {rq.rejection_reason}
        </Notice>
      )}

      <Section title="รายละเอียดคำขอ">
        <Card>
          <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt className="font-medium">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {rq.note && (
            <p className="mt-6">
              <span className="font-medium">หมายเหตุจากสาขา:</span> {rq.note}
            </p>
          )}
          {rq.approval_note && (
            <p className="mt-2">
              <span className="font-medium">หมายเหตุการอนุมัติ:</span> {rq.approval_note}
            </p>
          )}
        </Card>
      </Section>

      <Section title="รายการที่ขอ">
        <table aria-label="รายการที่ขอ" className="block w-full border-collapse text-table tabular-nums lg:table">
          <thead className="hidden lg:table-header-group">
            <tr>
              <th className={head}>วัตถุดิบ</th>
              <th className={`${head} text-right`}>ขอ</th>
              <th className={`${head} text-right`}>อนุมัติ</th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {rq.lines.map((l) => (
              <tr key={l.id} data-testid={`request-line-${l.item.code}`} className={row}>
                <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                  <span className="font-medium">{l.item.name_th}</span>
                  <span className="block">{l.item.code}</span>
                </td>
                <td className={`${cell} lg:text-right`} data-label="ขอ:">
                  {formatQty(l.qty_requested, l.item.base_unit)}
                </td>
                <td className={`${cell} lg:text-right`} data-label="อนุมัติ:">
                  {l.qty_approved === null ? "—" : formatQty(l.qty_approved, l.item.base_unit)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {preview.length > 0 && (
        <Section title="ล็อตที่จะจัด">
          <p className="mb-6">
            ตัดตามกติกาล็อตของแต่ละวัตถุดิบ (FEFO หมดอายุก่อนใช้ก่อน / FIFO รับก่อนใช้ก่อน) และข้ามล็อตที่หมดอายุแล้ว
            ระบบจัดล็อตใหม่อีกครั้งตอนยืนยันส่ง
          </p>
          <table aria-label="ล็อตที่จะจัด" className="block w-full border-collapse text-table tabular-nums lg:table">
            <thead className="hidden lg:table-header-group">
              <tr>
                <th className={head}>วัตถุดิบ</th>
                <th className={head}>ล็อต</th>
                <th className={head}>จุดเก็บ</th>
                <th className={head}>หมดอายุ</th>
                <th className={`${head} text-right`}>จำนวนที่จัด</th>
              </tr>
            </thead>
            <tbody className="block lg:table-row-group">
              {preview.map((p) => {
                const item = itemOf.get(p.item_id)!;
                return (
                  <tr
                    key={`${p.item_id}-${p.pick_no ?? "short"}`}
                    data-testid={p.is_short ? `pick-short-${p.item_code}` : `pick-${p.lot_code}`}
                    className={row}
                  >
                    <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                      <span className="font-medium">{item.name_th}</span>
                      <span className="block">ต้องการ {formatQty(p.qty_required, item.base_unit)}</span>
                    </td>
                    {p.is_short ? (
                      <td className={`${plainCell} md:col-span-2 lg:col-span-4`}>
                        <Status tone="critical">สต็อกไม่พอ</Status> ตัดได้ {formatQty(p.usable_qty, item.base_unit)}
                      </td>
                    ) : (
                      <>
                        <td className={cell} data-label="ล็อต:">
                          <span className="font-medium">{p.lot_code}</span>
                        </td>
                        <td className={cell} data-label="จุดเก็บ:">
                          {p.location_code}
                        </td>
                        <td className={cell} data-label="หมดอายุ:">
                          {formatDate(p.expires_on!)}
                        </td>
                        <td className={`${cell} lg:text-right`} data-label="จำนวนที่จัด:">
                          {formatQty(p.qty!, item.base_unit)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      )}

      {actions && (
        <Section title="ดำเนินการ">
          <Card>{actions}</Card>
        </Section>
      )}

      <Section title="ประวัติ">
        <ol className="space-y-3" aria-label="ประวัติคำขอ">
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
