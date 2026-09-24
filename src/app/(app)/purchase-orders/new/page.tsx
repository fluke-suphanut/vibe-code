import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader, TextLink } from "@/components/ui";
import { PoForm } from "@/features/purchasing/po-form";
import { poFormData } from "@/features/purchasing/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";

export default async function NewPurchaseOrderPage() {
  const user = await requireUser();
  if (!hasAnyRole(user, ["purchasing_manager"])) notFound();
  const data = await poFormData(user.sites);
  return (
    <>
      <PageHeader
        title="สร้างใบสั่งซื้อ"
        description={
          <>
            บันทึกเป็นร่างก่อนได้ PO ส่งให้ผู้ขายได้หลังผู้อนุมัติอนุมัติแล้วเท่านั้น ·{" "}
            <TextLink href="/purchase-orders">กลับไปรายการใบสั่งซื้อ</TextLink>
          </>
        }
      />
      {data.sites.length ? (
        <Card>
          <PoForm {...data} />
        </Card>
      ) : (
        <EmptyState>คุณไม่มีสิทธิ์ใน site ที่ออก PO ได้ (คลังกลาง)</EmptyState>
      )}
    </>
  );
}
