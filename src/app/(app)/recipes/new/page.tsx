import { notFound } from "next/navigation";
import { Card, PageHeader, TextLink } from "@/components/ui";
import { NewRecipeForm } from "@/features/recipes/recipe-forms";
import { hasAnyRole, requireUser } from "@/lib/auth";

export default async function NewRecipePage() {
  const user = await requireUser();
  if (!hasAnyRole(user, ["admin"])) notFound();
  return (
    <>
      <PageHeader
        title="เพิ่มสูตร"
        description={
          <>
            ใส่ส่วนผสมและวันเริ่มใช้ของเวอร์ชันแรกได้หลังบันทึก · <TextLink href="/recipes">กลับไปรายการสูตร</TextLink>
          </>
        }
      />
      <Card>
        <NewRecipeForm />
      </Card>
    </>
  );
}
