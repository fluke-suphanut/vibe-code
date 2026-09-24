import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, Card, PageHeader, Section, Status } from "@/components/ui";
import { PURCHASING_READERS, SUPPLIER_EDITORS } from "@/features/purchasing/labels";
import { PriceTable } from "@/features/purchasing/price-table";
import { listSuppliers } from "@/features/purchasing/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatNumber } from "@/lib/format";

export default async function SuppliersPage() {
  const user = await requireUser();
  if (!hasAnyRole(user, PURCHASING_READERS)) notFound();
  const suppliers = await listSuppliers();
  const canEdit = hasAnyRole(user, SUPPLIER_EDITORS);

  return (
    <>
      <PageHeader
        title="ผู้ขาย"
        description="ผู้ขายและราคาตกลงต่อหน่วยซื้อ (ไม่รวมภาษีและค่าส่ง) PO ใหม่เริ่มราคาจากรายการนี้"
        actions={canEdit && <ButtonLink href="/suppliers/new">เพิ่มผู้ขาย</ButtonLink>}
      />
      {suppliers.map((s) => (
        <Section key={s.id}>
          <Card data-testid={`supplier-${s.code}`}>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-subheading">
                  <Link href={`/suppliers/${s.id}`} className="bg-buttery-highlight px-1 text-aubergine-ink">
                    {s.name_th}
                  </Link>
                </h2>
                <p className="mt-2 text-table">
                  {s.code} · {s.contact ?? "ไม่มีข้อมูลติดต่อ"} · ส่งของภายใน {formatNumber(s.lead_time_days)} วัน ·{" "}
                  {s.supplier_prices.length} ราคา
                </p>
              </div>
              {!s.is_active && <Status tone="warning">ปิดใช้งาน</Status>}
            </div>
            <PriceTable prices={s.supplier_prices} />
          </Card>
        </Section>
      ))}
    </>
  );
}
