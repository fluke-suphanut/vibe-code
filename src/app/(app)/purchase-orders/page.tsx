import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, PageHeader, Section } from "@/components/ui";
import {
  isPoStatus,
  PO_STATUS_LABEL,
  PO_STATUSES,
  PURCHASING_READERS,
  type PoStatus,
} from "@/features/purchasing/labels";
import { PoTable } from "@/features/purchasing/po-table";
import { listPurchaseOrders, poActorNames } from "@/features/purchasing/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
// Always offered as filters; the later receiving states appear once a PO reaches them.
const MAIN: PoStatus[] = ["draft", "pending_approval", "approved", "rejected", "sent"];

export default async function PurchaseOrdersPage({ searchParams }: PageProps<"/purchase-orders">) {
  const user = await requireUser();
  if (!hasAnyRole(user, PURCHASING_READERS)) notFound();
  const site = await getCurrentSite(user);
  const raw = one((await searchParams).status);
  const status = isPoStatus(raw) ? raw : undefined;

  const [all, names] = await Promise.all([listPurchaseOrders({ siteId: site?.id }), poActorNames()]);
  const count = (s: PoStatus) => all.filter((po) => po.status === s).length;
  const filters = PO_STATUSES.filter((s) => MAIN.includes(s) || count(s) > 0);
  const pos = status ? all.filter((po) => po.status === status) : all;

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center px-3 ${
        active ? "bg-aubergine-ink text-paper-white" : "border border-hairline-mist bg-linen-card"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader
        title="ใบสั่งซื้อ"
        description={`PO ต้องได้รับอนุมัติก่อนส่งให้ผู้ขาย · ${site ? site.name_th : "ทุก site ที่เข้าถึงได้"}`}
        actions={
          hasAnyRole(user, ["purchasing_manager"]) && (
            <ButtonLink href="/purchase-orders/new">สร้างใบสั่งซื้อ</ButtonLink>
          )
        }
      />
      <Section>
        <nav aria-label="กรองตามสถานะ" className="mb-8 flex flex-wrap gap-2">
          {tab("/purchase-orders", `ทั้งหมด (${all.length})`, !status)}
          {filters.map((s) => tab(`/purchase-orders?status=${s}`, `${PO_STATUS_LABEL[s]} (${count(s)})`, status === s))}
        </nav>
        <PoTable
          pos={pos}
          names={names}
          empty={status ? `ไม่มี PO สถานะ${PO_STATUS_LABEL[status]}` : "ยังไม่มีใบสั่งซื้อใน site นี้"}
        />
      </Section>
    </>
  );
}
