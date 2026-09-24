import { notFound } from "next/navigation";
import { Card, PageHeader, TextLink } from "@/components/ui";
import { SUPPLIER_EDITORS } from "@/features/purchasing/labels";
import { SupplierForm } from "@/features/purchasing/supplier-forms";
import { hasAnyRole, requireUser } from "@/lib/auth";

export default async function NewSupplierPage() {
  const user = await requireUser();
  if (!hasAnyRole(user, SUPPLIER_EDITORS)) notFound();
  return (
    <>
      <PageHeader
        title="เพิ่มผู้ขาย"
        description={
          <>
            เพิ่มราคาตกลงได้หลังบันทึก · <TextLink href="/suppliers">กลับไปรายการผู้ขาย</TextLink>
          </>
        }
      />
      <Card>
        <SupplierForm />
      </Card>
    </>
  );
}
