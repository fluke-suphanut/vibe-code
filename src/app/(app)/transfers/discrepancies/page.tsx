import Link from "next/link";
import { EmptyState, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { ResolveDiscrepancyForm } from "@/features/transfers/forms";
import { DISCREPANCY_STATUS_LABEL, DISCREPANCY_STATUS_TONE, WAREHOUSE_ROLES } from "@/features/transfers/labels";
import { directory, listDiscrepancies, type Discrepancy } from "@/features/transfers/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDateTime, formatQty, formatTHB } from "@/lib/format";
import { getCurrentSite } from "@/lib/site";

const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";
const link = "whitespace-nowrap bg-buttery-highlight px-1 font-medium text-aubergine-ink";

// Transfer discrepancies (spec §4.5, §8.3): what left the warehouse but did not arrive,
// held for investigation until the warehouse records its finding.
export default async function DiscrepanciesPage() {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  const [all, names] = await Promise.all([listDiscrepancies(), directory()]);
  const branchId = site?.type === "branch" ? site.id : null;
  const rows = branchId ? all.filter((d) => d.transfer?.to_site_id === branchId) : all;
  const open = rows.filter((d) => d.status === "under_investigation");
  const closed = rows.filter((d) => d.status === "resolved");
  const canResolve = (d: Discrepancy) =>
    hasAnyRole(user, WAREHOUSE_ROLES) && user.sites.some((s) => s.id === d.transfer?.from_site_id);

  const table = (list: Discrepancy[], label: string, empty: string) =>
    list.length === 0 ? (
      <EmptyState>{empty}</EmptyState>
    ) : (
      <table aria-label={label} className="block w-full border-collapse text-table tabular-nums lg:table">
        <thead className="hidden lg:table-header-group">
          <tr>
            <th className={head}>ใบโอน / สาขา</th>
            <th className={head}>วัตถุดิบ</th>
            <th className={`${head} text-right`}>ส่ง / รับ</th>
            <th className={`${head} text-right`}>ส่วนต่าง</th>
            <th className={head}>สาเหตุที่สาขาแจ้ง</th>
            <th className={head}>สถานะ</th>
          </tr>
        </thead>
        <tbody className="block lg:table-row-group">
          {list.map((d) => (
            <tr
              key={d.id}
              data-testid={`discrepancy-${d.transfer?.code}-${d.item.code}`}
              className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
            >
              <td className={`${plainCell} md:col-span-2 lg:col-span-1`}>
                {d.transfer && (
                  <Link href={`/transfers/shipments/${d.transfer.id}`} className={link}>
                    {d.transfer.code}
                  </Link>
                )}
                <span className="block">{d.transfer ? names.site(d.transfer.to_site_id) : "—"}</span>
              </td>
              <td className={cell} data-label="วัตถุดิบ:">
                <span className="font-medium">{d.item.name_th}</span>
              </td>
              <td className={`${cell} lg:text-right`} data-label="ส่ง / รับ:">
                {formatQty(d.qty_shipped, d.item.base_unit)} / {formatQty(d.qty_received, d.item.base_unit)}
              </td>
              <td className={`${cell} lg:text-right`} data-label="ส่วนต่าง:">
                <span className="font-medium" data-testid="discrepancy-qty">
                  {formatQty(d.qty_diff, d.item.base_unit)}
                </span>
                <span className="block">{formatTHB(d.value_thb)}</span>
              </td>
              <td className={`${cell} md:col-span-2 lg:col-span-1 lg:max-w-64`} data-label="สาเหตุ:">
                {d.note}
                <span className="block">
                  {names.user(d.reported_by)} · {formatDateTime(d.reported_at)}
                </span>
              </td>
              <td className={`${cell} md:col-span-2 lg:col-span-1`} data-label="สถานะ:">
                <Status tone={DISCREPANCY_STATUS_TONE[d.status]}>{DISCREPANCY_STATUS_LABEL[d.status]}</Status>
                {d.resolution && (
                  <span className="block">
                    {d.resolution} · {names.user(d.resolved_by)}
                  </span>
                )}
                {d.status === "under_investigation" && canResolve(d) && (
                  <div className="mt-4 lg:min-w-64">
                    <ResolveDiscrepancyForm id={d.id} transferId={d.transfer_id} label={`${d.transfer?.code} ${d.item.name_th}`} />
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );

  return (
    <>
      <PageHeader
        title="ส่วนต่างการรับโอน"
        description={
          <>
            ของที่คลังส่งแต่สาขารับไม่ครบ ไม่เข้าสต็อกของทั้งสองฝั่งและรอสอบสวน ·{" "}
            <TextLink href="/transfers">กลับไปเติมสาขา</TextLink>
          </>
        }
      />
      <Section title="รอสอบสวน">{table(open, "ส่วนต่างรอสอบสวน", "ไม่มีส่วนต่างรอสอบสวน")}</Section>
      <Section title="ปิดการสอบสวนแล้ว">{table(closed, "ส่วนต่างที่ปิดแล้ว", "ยังไม่มีส่วนต่างที่ปิดการสอบสวน")}</Section>
    </>
  );
}
