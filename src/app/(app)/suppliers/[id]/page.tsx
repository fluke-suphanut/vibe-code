import { notFound } from "next/navigation";
import { Card, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { PURCHASING_READERS, SUPPLIER_EDITORS } from "@/features/purchasing/labels";
import { PriceTable } from "@/features/purchasing/price-table";
import { getSupplier, poFormData } from "@/features/purchasing/queries";
import { DeletePriceButton, PriceForm, SupplierForm } from "@/features/purchasing/supplier-forms";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatNumber } from "@/lib/format";

export default async function SupplierPage({ params, searchParams }: PageProps<"/suppliers/[id]">) {
  const user = await requireUser();
  if (!hasAnyRole(user, PURCHASING_READERS)) notFound();
  const { id } = await params;
  const { created } = await searchParams;
  const supplier = await getSupplier(id);
  if (!supplier) notFound();
  const canEdit = hasAnyRole(user, SUPPLIER_EDITORS);
  const items = canEdit ? (await poFormData(user.sites)).items : [];

  return (
    <>
      <PageHeader
        title={supplier.name_th}
        description={
          <>
            {supplier.code} · {supplier.contact ?? "ไม่มีข้อมูลติดต่อ"} · ส่งของภายใน{" "}
            {formatNumber(supplier.lead_time_days)} วัน{" "}
            {!supplier.is_active && <Status tone="warning">ปิดใช้งาน</Status>}
            <span className="mt-2 block">
              <TextLink href="/suppliers">กลับไปรายการผู้ขาย</TextLink>
            </span>
          </>
        }
      />
      {created && <Notice>เพิ่มผู้ขายแล้ว เพิ่มราคาตกลงด้านล่างได้เลย</Notice>}

      <Section title="ราคาตกลง">
        <PriceTable
          prices={supplier.supplier_prices}
          action={
            canEdit
              ? (p) => (
                  <DeletePriceButton
                    supplierId={supplier.id}
                    priceId={p.id}
                    label={`${p.item.name_th} ${p.purchase_unit}`}
                  />
                )
              : undefined
          }
        />
      </Section>

      {canEdit && (
        <>
          <Section title="เพิ่มหรือแก้ราคา">
            <Card>
              <p className="mb-6">เลือกวัตถุดิบและหน่วยซื้อที่มีราคาอยู่แล้วเพื่อเปลี่ยนราคา</p>
              <PriceForm supplierId={supplier.id} items={items} />
            </Card>
          </Section>
          <Section title="ข้อมูลผู้ขาย">
            <Card>
              <SupplierForm supplier={supplier} />
            </Card>
          </Section>
        </>
      )}
    </>
  );
}
