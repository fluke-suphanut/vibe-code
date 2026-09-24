import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  FileClock,
  PackageMinus,
  Trash2,
  Truck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ItemThumb } from "@/components/thumbs";
import { Card, cx, EmptyState, PageHeader, Status } from "@/components/ui";
import { ActivityChart, WasteByType } from "@/features/overview/charts";
import { CountUp } from "@/features/overview/count-up";
import { loadOverview } from "@/features/overview/queries";
import { Sparkline } from "@/features/overview/sparkline";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDateTime, formatQty } from "@/lib/format";
import { getCurrentSite } from "@/lib/site";

const MOVEMENT_LABEL: Record<string, string> = {
  opening_balance: "ยอดตั้งต้น",
  receipt: "รับเข้า",
  transfer_out: "ส่งโอน",
  transfer_in: "รับโอน",
  sale: "ขาย (POS)",
  waste: "ของเสีย",
  restock_inspected: "คืนเข้าที่ผ่านตรวจ",
  count_adjustment: "ปรับจากตรวจนับ",
  adjustment: "ปรับยอด",
  reversal: "กลับรายการ",
};

type Tone = "primary" | "danger" | "warning" | "info" | "success";
const TONE: Record<Tone, { icon: string; bar: string }> = {
  primary: { icon: "bg-primary-soft text-primary", bar: "from-rose-400 to-primary" },
  danger: { icon: "bg-danger-soft text-danger", bar: "from-red-400 to-danger" },
  warning: { icon: "bg-warning-soft text-warning", bar: "from-amber-300 to-warning" },
  info: { icon: "bg-info-soft text-info", bar: "from-sky-300 to-info" },
  success: { icon: "bg-success-soft text-success", bar: "from-emerald-300 to-success" },
};

function Kpi({
  href,
  icon: Icon,
  tone,
  label,
  value,
  hint,
  children,
}: {
  href: string;
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: ReactNode;
  hint: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Link href={href} className="group block focus-visible:rounded-lg">
      <Card interactive className="relative h-full overflow-hidden">
        <span className={cx("absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-80", TONE[tone].bar)} aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <span className={cx("grid size-10 place-items-center rounded-lg", TONE[tone].icon)}>
            <Icon className="size-5" aria-hidden />
          </span>
          <ArrowUpRight
            className="size-4 text-ink-subtle transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink"
            aria-hidden
          />
        </div>
        <p className="mt-4 text-table font-medium text-ink-muted">{label}</p>
        <p className="mt-1 text-[28px] leading-tight font-semibold tracking-tight">{value}</p>
        <p className="mt-1 text-table text-ink-muted">{hint}</p>
        {children && <div className="mt-3">{children}</div>}
      </Card>
    </Link>
  );
}

export default async function OverviewPage() {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  const { summary: s, recent } = await loadOverview(site?.id ?? null);
  const canSeePurchasing = hasAnyRole(user, [
    "admin",
    "purchasing_manager",
    "approver",
    "warehouse_staff",
    "executive",
  ]);
  const attentionCount = s.expiredLots + s.nearExpiryLots;

  return (
    <>
      <PageHeader
        eyebrow="ภาพรวม"
        title={`สวัสดี ${user.nameTh.split(" ")[0]}`}
        description={site ? site.name_th : "ทุก site ที่คุณเข้าถึงได้"}
      />
      <p data-testid="accessible-sites" className="-mt-5 mb-8 text-table text-ink-subtle">
        site ที่เข้าถึงได้: {user.sites.map((x) => x.name_th).join(", ")}
      </p>

      <div className="stagger mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi
          href="/stock"
          icon={Wallet}
          tone="primary"
          label="มูลค่าสต็อกคงเหลือ"
          value={<CountUp value={s.stockValueThb} decimals={0} prefix="฿" />}
          hint="ตามต้นทุนล็อตที่รับจริง"
        />
        <Kpi
          href={s.expiredLots > 0 ? "/stock?status=expired" : "/stock?status=near_expiry"}
          icon={AlertTriangle}
          tone={s.expiredLots > 0 ? "danger" : "warning"}
          label="ล็อตที่ต้องจัดการ"
          value={<CountUp value={attentionCount} />}
          hint={
            <>
              หมดอายุ {s.expiredLots} · ใกล้หมดอายุ {s.nearExpiryLots}
            </>
          }
        />
        <Kpi
          href="/stock"
          icon={PackageMinus}
          tone="warning"
          label="ต่ำกว่าจุดสั่งซื้อ"
          value={<CountUp value={s.belowReorder.length} />}
          hint="รายการที่ควรสั่งหรือขอเติม"
        />
        {canSeePurchasing && (
          <Kpi
            href="/purchase-orders?status=pending_approval"
            icon={FileClock}
            tone="info"
            label="PO รออนุมัติ"
            value={<CountUp value={s.pendingPoCount} />}
            hint="ใบสั่งซื้อที่รอผู้อนุมัติ"
          />
        )}
        <Kpi
          href="/transfers"
          icon={Truck}
          tone="info"
          label="ระหว่างขนส่ง"
          value={<CountUp value={s.inTransitTransfers} />}
          hint="ใบโอนที่ยังไม่ยืนยันรับ"
        />
        <Kpi
          href="/waste"
          icon={Trash2}
          tone="danger"
          label="ของเสีย 7 วัน"
          value={<CountUp value={s.wasteWeekThb} decimals={2} prefix="฿" />}
          hint="มูลค่าตามต้นทุนล็อต"
        >
          <Sparkline
            values={s.wasteSeries.map((d) => d.value)}
            label="มูลค่าของเสียรายวัน 7 วันล่าสุด"
            className="text-danger"
          />
        </Kpi>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-subheading">การเคลื่อนไหวของสต็อก 7 วัน</h2>
            <Link href="/stock" className="inline-flex items-center gap-1 text-table font-medium text-primary">
              สต็อก <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ActivityChart series={s.activitySeries} />
        </Card>
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-subheading">ของเสียตามประเภท</h2>
            <Link href="/waste" className="inline-flex items-center gap-1 text-table font-medium text-primary">
              ของเสีย <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <WasteByType rows={s.wasteByType} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-subheading">ล็อตที่ต้องจัดการ</h2>
            <div className="flex items-center gap-4 text-table font-medium">
              <Link href="/stock?status=expired" className="text-danger hover:underline">
                หมดอายุ {s.expiredLots}
              </Link>
              <Link href="/stock?status=near_expiry" className="inline-flex items-center gap-1 text-primary">
                ใกล้หมดอายุ {s.nearExpiryLots} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
          {s.attention.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={Boxes}>ไม่มีล็อตที่หมดอายุหรือใกล้หมดอายุ</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {s.attention.slice(0, 6).map((l) => (
                <li
                  key={l.lot_code}
                  className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-muted"
                >
                  <ItemThumb code={l.item_code ?? ""} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.item_name_th}</p>
                    <p className="truncate text-table text-ink-muted">
                      {l.lot_code} · {l.site_name_th}
                    </p>
                  </div>
                  <div className="text-right">
                    <Status tone={l.expiry_status === "expired" ? "critical" : "warning"}>
                      {l.expiry_status === "expired"
                        ? `หมดอายุ ${Math.abs(l.days_to_expiry)} วันแล้ว`
                        : l.days_to_expiry === 0
                          ? "หมดอายุวันนี้"
                          : `อีก ${l.days_to_expiry} วัน`}
                    </Status>
                    <p className="mt-1 text-table text-ink-muted tabular-nums">
                      {formatQty(l.available_qty, l.base_unit)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-subheading">ต่ำกว่าจุดสั่งซื้อ</h2>
            <Link href="/transfers" className="inline-flex items-center gap-1 text-table font-medium text-primary">
              ขอเติม <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          {s.belowReorder.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={PackageMinus}>ทุกรายการอยู่เหนือจุดสั่งซื้อ</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {s.belowReorder.slice(0, 6).map((b) => {
                const pct = Math.max(4, Math.min(100, (Number(b.available_qty) / Number(b.reorder_point)) * 100));
                return (
                  <li key={`${b.site_name_th}-${b.item_name_th}`} className="px-5 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate font-medium">
                        {b.item_name_th}{" "}
                        <span className="text-table font-normal text-ink-muted">· {b.site_name_th}</span>
                      </p>
                      <p className="shrink-0 text-table text-ink-muted tabular-nums">
                        {formatQty(b.available_qty, b.base_unit)} / {formatQty(b.reorder_point ?? 0, b.base_unit)}
                      </p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className={cx(
                          "h-full rounded-full bg-gradient-to-r",
                          pct < 35 ? "from-red-400 to-danger" : "from-amber-300 to-warning",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-0">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-subheading">กิจกรรมล่าสุด</h2>
        </div>
        {recent.length === 0 ? (
          <div className="p-5">
            <EmptyState>ยังไม่มีการเคลื่อนไหวของสต็อก</EmptyState>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {recent.map((m) => {
              const inbound = Number(m.qty) > 0;
              return (
                <li key={m.id} className="flex items-center gap-4 px-5 py-3">
                  <span
                    className={cx(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      inbound ? "bg-success-soft text-success" : "bg-surface-muted text-ink-muted",
                    )}
                  >
                    {inbound ? (
                      <ArrowDownLeft className="size-4" aria-hidden />
                    ) : (
                      <ArrowUpRight className="size-4" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      <span className="font-medium">{MOVEMENT_LABEL[m.movement_type] ?? m.movement_type}</span>{" "}
                      <span className="text-ink-muted">· {m.lot_code}</span>
                    </p>
                    <p className="truncate text-table text-ink-subtle">
                      {formatDateTime(m.occurred_at)}
                      {m.actor_name ? ` · ${m.actor_name}` : ""}
                    </p>
                  </div>
                  <p className={cx("shrink-0 font-medium tabular-nums", inbound ? "text-success" : "text-ink")}>
                    {inbound ? "+" : ""}
                    {formatQty(m.qty, m.base_unit)}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </>
  );
}
