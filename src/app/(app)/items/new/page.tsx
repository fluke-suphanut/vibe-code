import { notFound } from "next/navigation";
import { Card, PageHeader, TextLink } from "@/components/ui";
import { ItemForm } from "@/features/items/item-form";
import { categoriesOf, listItems } from "@/features/items/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";

export default async function NewItemPage() {
  const user = await requireUser();
  if (!hasAnyRole(user, ["admin"])) notFound();
  const categories = categoriesOf(await listItems());
  return (
    <>
      <PageHeader
        title="เพิ่มวัตถุดิบ"
        description={
          <>
            เพิ่มหน่วยแปลง (เช่น ลัง แผง กระสอบ) ได้หลังบันทึก · <TextLink href="/items">กลับไปรายการวัตถุดิบ</TextLink>
          </>
        }
      />
      <Card>
        <ItemForm categories={categories} />
      </Card>
    </>
  );
}
