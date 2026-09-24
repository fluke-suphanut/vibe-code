import { Card, Field, Input, PageHeader, Section, TextLink } from "@/components/ui";
import { createUser } from "@/features/settings/actions";
import { AccessFields, ActionForm, ReasonField } from "@/features/settings/forms";
import { listSites } from "@/features/settings/queries";

export default async function NewUserPage() {
  const sites = await listSites();
  return (
    <>
      <PageHeader
        title="เพิ่มผู้ใช้"
        description="สร้างบัญชีพร้อมรหัสผ่านเริ่มต้น แล้วแจ้งผู้ใช้ให้เข้าสู่ระบบด้วยอีเมลนี้"
        actions={<TextLink href="/settings/users">← ผู้ใช้ทั้งหมด</TextLink>}
      />
      <Section>
        <Card>
          <ActionForm action={createUser} submitLabel="สร้างผู้ใช้" pendingLabel="กำลังสร้าง…" testId="create-user-form">
            <div className="grid gap-6 md:grid-cols-2">
              <Field label="ชื่อ-นามสกุล">
                <Input name="name_th" autoComplete="off" />
              </Field>
              <Field label="อีเมล">
                <Input name="email" type="email" autoComplete="off" />
              </Field>
              <Field label="รหัสผ่านเริ่มต้น" hint="อย่างน้อย 8 ตัวอักษร">
                <Input name="password" type="password" autoComplete="new-password" />
              </Field>
              <Field label="รหัสพนักงาน (ไม่บังคับ)" hint="เช่น U-MGR-RAMA9">
                <Input name="code" autoComplete="off" />
              </Field>
            </div>
            <AccessFields sites={sites} />
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
