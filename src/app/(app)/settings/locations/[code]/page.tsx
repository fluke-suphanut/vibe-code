import { notFound } from "next/navigation";
import { Card, Field, Input, PageHeader, Section, TextLink } from "@/components/ui";
import { deleteLocation, updateLocation } from "@/features/settings/actions";
import { AuditTable } from "@/features/settings/audit-table";
import { ActionForm, Checkbox, ReasonField } from "@/features/settings/forms";
import { activeLabel } from "@/features/settings/labels";
import { getLocationByCode, listAudit } from "@/features/settings/queries";

export default async function LocationSettingsPage({ params }: PageProps<"/settings/locations/[code]">) {
  const { code } = await params;
  const location = await getLocationByCode(decodeURIComponent(code));
  if (!location) notFound();
  const history = await listAudit({ entity: "location", entityIds: [location.id] });
  const siteHref = `/settings/sites/${encodeURIComponent(location.site.code)}`;

  return (
    <>
      <PageHeader
        title={location.name_th}
        description={`จุดเก็บ ${location.code} · ${location.site.name_th} · ${activeLabel(location.is_active)}`}
        actions={<TextLink href={siteHref}>← {location.site.name_th}</TextLink>}
      />

      <Section title="ข้อมูลจุดเก็บ">
        <Card>
          <ActionForm action={updateLocation} submitLabel="บันทึก" testId="edit-location-form">
            <input type="hidden" name="id" value={location.id} />
            <Field label="ชื่อ">
              <Input name="name_th" defaultValue={location.name_th} autoComplete="off" />
            </Field>
            <Checkbox
              name="is_active"
              label="ใช้งาน (เอาเครื่องหมายออกเพื่อปิดใช้งาน)"
              defaultChecked={location.is_active}
            />
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>

      <Section title="ประวัติการแก้ไข">
        <AuditTable rows={history} showSubject={false} />
      </Section>

      <Section title="ลบจุดเก็บ">
        <Card>
          <p className="mb-6">ลบได้เฉพาะจุดเก็บที่ยังไม่มีข้อมูลอ้างอิง หากมีสต็อกหรือเอกสารแล้วให้ปิดใช้งานแทน</p>
          <ActionForm action={deleteLocation} submitLabel="ลบจุดเก็บ" variant="secondary" testId="delete-location-form">
            <input type="hidden" name="id" value={location.id} />
            <input type="hidden" name="site_code" value={location.site.code} />
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
