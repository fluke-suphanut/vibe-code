import { notFound } from "next/navigation";
import { Card, Notice, PageHeader, TextLink } from "@/components/ui";
import { PoForm } from "@/features/purchasing/po-form";
import { getPurchaseOrder, poFormData } from "@/features/purchasing/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";

export default async function EditPurchaseOrderPage({ params }: PageProps<"/purchase-orders/[id]/edit">) {
  const user = await requireUser();
  if (!hasAnyRole(user, ["purchasing_manager"])) notFound();
  const { id } = await params;
  const po = await getPurchaseOrder(id);
  if (!po || !["draft", "rejected"].includes(po.status)) notFound();
  const data = await poFormData(user.sites);

  return (
    <>
      <PageHeader
        title={`แก้ไข ${po.code}`}
        description={<TextLink href={`/purchase-orders/${po.id}`}>กลับไปหน้า PO</TextLink>}
      />
      {po.status === "rejected" && (
        <Notice tone="critical">
          ถูกปฏิเสธ: {po.rejection_reason} · บันทึกแล้ว PO จะกลับเป็นร่าง แล้วส่งอนุมัติใหม่ได้
        </Notice>
      )}
      <Card>
        <PoForm
          {...data}
          po={{
            id: po.id,
            code: po.code,
            site_id: po.site_id,
            supplier_id: po.supplier_id,
            reason: po.reason,
            expected_on: po.expected_on,
            lines: po.purchase_order_lines.map((l) => ({
              item_id: l.item_id,
              qty: l.qty,
              purchase_unit: l.purchase_unit,
              unit_price_thb: l.unit_price_thb,
              note: l.note,
            })),
          }}
        />
      </Card>
    </>
  );
}
