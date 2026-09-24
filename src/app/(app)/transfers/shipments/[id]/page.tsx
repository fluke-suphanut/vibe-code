import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Card, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { ReceiveForm } from "@/features/transfers/forms";
import { DISCREPANCY_STATUS_LABEL, DISCREPANCY_STATUS_TONE, RECEIVER_ROLES } from "@/features/transfers/labels";
import { directory, getTransfer, siteLocations } from "@/features/transfers/queries";
import { TransferStatusLabel } from "@/features/transfers/request-table";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatQty, formatTHB } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";
const row =
  "mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0";
const link = "bg-buttery-highlight px-1 text-aubergine-ink";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DONE: Record<string, string> = {
  shipped: "ยืนยันส่งแล้ว ของอยู่ระหว่างขนส่งจนกว่าสาขาจะยืนยันรับ",
  received: "บันทึกรับของแล้ว ยอดเข้าสต็อกสาขาตามจำนวนที่รับจริง",
};

/** Where each item goes by default: the location of its latest lot at the branch (as the database decides). */
async function defaultLocations(siteId: string, itemIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lots")
    .select("item_id, location_id, received_at")
    .eq("site_id", siteId)
    .in("item_id", itemIds)
    .order("received_at", { ascending: false });
  if (error) throw error;
  const out = new Map<string, string>();
  for (const l of data ?? []) if (!out.has(l.item_id)) out.set(l.item_id, l.location_id);
  return out;
}

export default async function ShipmentPage({ params, searchParams }: PageProps<"/transfers/shipments/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const done = one((await searchParams).done);
  const t = await getTransfer(id);
  if (!t) notFound();
  const names = await directory();
  const canReceive =
    t.status === "in_transit" && hasAnyRole(user, RECEIVER_ROLES) && user.sites.some((s) => s.id === t.to_site_id);

  let receive: ReactNode = null;
  if (canReceive) {
    const [locations, defaults] = await Promise.all([
      siteLocations(t.to_site_id),
      defaultLocations(
        t.to_site_id,
        t.lines.map((l) => l.item_id),
      ),
    ]);
    const active = new Set(locations.map((l) => l.id));
    receive = (
      <ReceiveForm
        id={t.id}
        code={t.code}
        locations={locations}
        lines={t.lines.map((l) => {
          const preferred = defaults.get(l.item_id);
          return {
            itemId: l.item_id,
            code: l.item.code,
            name: l.item.name_th,
            baseUnit: l.item.base_unit,
            qty: l.qty_shipped,
            defaultLocation: preferred && active.has(preferred) ? preferred : (locations[0]?.id ?? ""),
          };
        })}
      />
    );
  }

  const summary: [string, ReactNode][] = [
    ["ส่งจาก", names.site(t.from_site_id)],
    ["ส่งถึง", names.site(t.to_site_id)],
    ["ส่งโดย", `${names.user(t.shipped_by)} · ${formatDateTime(t.shipped_at)}`],
    ["รับโดย", t.received_at ? `${names.user(t.received_by)} · ${formatDateTime(t.received_at)}` : "ยังไม่รับ"],
  ];
  const discrepancyOf = new Map(t.discrepancies.map((d) => [d.item_id, d]));

  return (
    <>
      <PageHeader
        title={`ใบโอน ${t.code}`}
        description={
          <>
            <TransferStatusLabel status={t.status} /> · {names.site(t.from_site_id)} → {names.site(t.to_site_id)}
            <span className="mt-2 block">
              {t.request && (
                <>
                  <TextLink href={`/transfers/requests/${t.request.id}`}>คำขอ {t.request.code}</TextLink> ·{" "}
                </>
              )}
              <TextLink href="/transfers">กลับไปเติมสาขา</TextLink>
            </span>
          </>
        }
      />
      {DONE[done] && <Notice>{DONE[done]}</Notice>}
      {t.status === "in_transit" && (
        <Notice tone="warning">
          ระหว่างขนส่ง: ยอดนี้ออกจากคลังกลางแล้วแต่ยังไม่เข้าสต็อกสาขา จนกว่าสาขาจะยืนยันจำนวนที่รับ
        </Notice>
      )}

      <Section title="รายละเอียดใบโอน">
        <Card>
          <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-4">
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt className="font-medium">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {t.receive_note && (
            <p className="mt-6">
              <span className="font-medium">หมายเหตุการรับ:</span> {t.receive_note}
            </p>
          )}
        </Card>
      </Section>

      <Section title="รายการและล็อตที่ส่ง">
        <table aria-label="รายการและล็อตที่ส่ง" className="block w-full border-collapse text-table tabular-nums lg:table">
          <thead className="hidden lg:table-header-group">
            <tr>
              <th className={head}>วัตถุดิบ</th>
              <th className={head}>ล็อตที่ส่ง</th>
              <th className={`${head} text-right`}>ส่ง</th>
              <th className={`${head} text-right`}>รับจริง</th>
              <th className={head}>ส่วนต่าง</th>
            </tr>
          </thead>
          <tbody className="block lg:table-row-group">
            {t.lines.map((l) => {
              const d = discrepancyOf.get(l.item_id);
              return (
                <tr key={l.id} data-testid={`shipment-line-${l.item.code}`} className={row}>
                  <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                    <span className="font-medium">{l.item.name_th}</span>
                    <span className="block">{l.item.code}</span>
                  </td>
                  <td className={`${cell} md:col-span-2 lg:col-span-1`} data-label="ล็อตที่ส่ง:">
                    <ul className="space-y-2">
                      {l.picks.map((p) => (
                        <li key={p.id} data-testid={`shipped-lot-${p.source_lot_code}`}>
                          <span className="font-medium">{p.source_lot_code}</span> · {formatQty(p.qty, l.item.base_unit)}
                          <span className="block">
                            {p.source_location_code} · หมดอายุ {formatDate(p.expires_on)}
                          </span>
                          {p.qty_received !== null && (
                            <span className="block">
                              {p.dest_lot_id && p.dest_lot ? (
                                <>
                                  เข้าล็อต{" "}
                                  <Link href={`/stock/lots/${p.dest_lot_id}`} className={link}>
                                    {p.dest_lot.code}
                                  </Link>{" "}
                                  {formatQty(p.qty_received, l.item.base_unit)}
                                  {p.dest_lot.location && ` · ${p.dest_lot.location.name_th}`}
                                </>
                              ) : Number(p.qty_received) > 0 ? (
                                `สาขารับ ${formatQty(p.qty_received, l.item.base_unit)}`
                              ) : (
                                "ไม่ได้รับ"
                              )}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="ส่ง:">
                    {formatQty(l.qty_shipped, l.item.base_unit)}
                  </td>
                  <td className={`${cell} lg:text-right`} data-label="รับจริง:" data-testid="line-received">
                    {l.qty_received === null ? "รอรับ" : formatQty(l.qty_received, l.item.base_unit)}
                  </td>
                  <td className={cell} data-label="ส่วนต่าง:">
                    {d ? (
                      <>
                        <Status tone={DISCREPANCY_STATUS_TONE[d.status]}>
                          {DISCREPANCY_STATUS_LABEL[d.status]} {formatQty(d.qty_diff, l.item.base_unit)}
                        </Status>
                        <span className="block">{d.note}</span>
                      </>
                    ) : l.qty_received === null ? (
                      "—"
                    ) : (
                      "รับครบ"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>

      {receive && (
        <Section title="ยืนยันรับของ">
          <Card>
            <p className="mb-6">
              ใส่จำนวนที่รับจริง ถ้ารับไม่ครบให้ระบุสาเหตุ ส่วนที่ขาดจะถูกบันทึกเป็นส่วนต่างเพื่อสอบสวน
              และไม่เข้าสต็อกสาขา
            </p>
            {receive}
          </Card>
        </Section>
      )}

      {t.discrepancies.length > 0 && (
        <Section title="ส่วนต่างของใบโอนนี้">
          <ul className="space-y-3">
            {t.discrepancies.map((d) => {
              const line = t.lines.find((l) => l.item_id === d.item_id)!;
              return (
                <li key={d.id} className="border-l-2 border-hairline-mist pl-4">
                  <span className="font-medium">{line.item.name_th}</span> ขาด {formatQty(d.qty_diff, line.item.base_unit)}{" "}
                  (มูลค่า {formatTHB(d.value_thb)}) · {DISCREPANCY_STATUS_LABEL[d.status]}
                  {d.resolution && <span className="block">ผลการสอบสวน: {d.resolution}</span>}
                </li>
              );
            })}
          </ul>
          <p className="mt-6">
            <TextLink href="/transfers/discrepancies">ไปที่รายการส่วนต่าง</TextLink>
          </p>
        </Section>
      )}
    </>
  );
}
