import { notFound } from "next/navigation";
import { Card, Field, Input, Notice, PageHeader, Section, TextLink } from "@/components/ui";
import { updateUser } from "@/features/settings/actions";
import { AuditTable } from "@/features/settings/audit-table";
import { AccessFields, ActionForm, Checkbox, ReasonField } from "@/features/settings/forms";
import { activeLabel } from "@/features/settings/labels";
import { getUser, listAudit, listSites } from "@/features/settings/queries";
import { requireUser } from "@/lib/auth";

export default async function UserSettingsPage({ params, searchParams }: PageProps<"/settings/users/[id]">) {
  const [{ id }, { created }, me] = await Promise.all([params, searchParams, requireUser()]);
  const user = await getUser(id);
  if (!user) notFound();
  const [sites, history] = await Promise.all([
    listSites(),
    listAudit({ entity: "app_user", entityIds: [user.id] }),
  ]);
  const isSelf = me.id === user.id;

  return (
    <>
      <PageHeader
        title={user.name_th}
        description={`${user.email}${user.code ? ` · ${user.code}` : ""} · ${activeLabel(user.is_active)}`}
        actions={<TextLink href="/settings/users">← ผู้ใช้ทั้งหมด</TextLink>}
      />
      {created && <Notice>สร้างผู้ใช้แล้ว ผู้ใช้เข้าสู่ระบบได้ด้วยอีเมลและรหัสผ่านเริ่มต้น</Notice>}

      <Section title="บทบาทและสิทธิ์">
        <Card>
          <ActionForm action={updateUser} submitLabel="บันทึก" testId="edit-user-form">
            <input type="hidden" name="id" value={user.id} />
            <input type="hidden" name="was_active" value={String(user.is_active)} />
            <Field label="ชื่อ-นามสกุล">
              <Input name="name_th" defaultValue={user.name_th} autoComplete="off" />
            </Field>
            <AccessFields sites={sites} roles={user.roles} allSites={user.all_sites} siteIds={user.siteIds} />
            <Checkbox
              name="is_active"
              label="ใช้งาน (เอาเครื่องหมายออกเพื่อปิดใช้งานและระงับการเข้าสู่ระบบ)"
              defaultChecked={user.is_active}
            />
            {isSelf && (
              <p className="text-table">
                นี่คือบัญชีของคุณ: ถอดบทบาทผู้ดูแลระบบหรือปิดใช้งานตัวเองไม่ได้
              </p>
            )}
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>

      <Section title="ประวัติการแก้ไข">
        <AuditTable rows={history} showSubject={false} />
      </Section>
    </>
  );
}
