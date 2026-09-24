import { notFound } from "next/navigation";
import { Card, Field, Input, PageHeader, Section, Status, Table, TextLink, Th } from "@/components/ui";
import { createLocation, deleteSite, updateSite } from "@/features/settings/actions";
import { AuditTable } from "@/features/settings/audit-table";
import { ActionForm, Checkbox, ReasonField } from "@/features/settings/forms";
import { Cell, stackedTable } from "@/features/settings/stacked";
import { activeLabel, SITE_TYPE_LABEL } from "@/features/settings/labels";
import { getSiteByCode, listAudit } from "@/features/settings/queries";

export default async function SiteSettingsPage({ params }: PageProps<"/settings/sites/[code]">) {
  const { code } = await params;
  const site = await getSiteByCode(decodeURIComponent(code));
  if (!site) notFound();
  const history = await listAudit({ entityIds: [site.id, ...site.locations.map((l) => l.id)] });

  return (
    <>
      <PageHeader
        title={site.name_th}
        description={`${SITE_TYPE_LABEL[site.type]} · รหัส ${site.code} · ${activeLabel(site.is_active)}`}
        actions={<TextLink href="/settings/sites">← ทุก site</TextLink>}
      />

      <Section title="ข้อมูล site">
        <Card>
          <ActionForm action={updateSite} submitLabel="บันทึก" testId="edit-site-form">
            <input type="hidden" name="id" value={site.id} />
            <div className="grid gap-6 md:grid-cols-2">
              <Field label="ชื่อ">
                <Input name="name_th" defaultValue={site.name_th} autoComplete="off" />
              </Field>
              <Field label="เขตเวลา">
                <Input name="timezone" defaultValue={site.timezone} autoComplete="off" />
              </Field>
            </div>
            <div>
              <Checkbox name="is_pilot" label="สาขานำร่อง" defaultChecked={site.is_pilot} />
              <Checkbox name="is_active" label="ใช้งาน (เอาเครื่องหมายออกเพื่อปิดใช้งาน)" defaultChecked={site.is_active} />
            </div>
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>

      <Section title="จุดเก็บ">
        {site.locations.length > 0 && (
          <div className="mb-8">
            <Table data-testid="locations-table" className={stackedTable}>
              <thead>
                <tr>
                  <Th>รหัส</Th>
                  <Th>ชื่อ</Th>
                  <Th>สถานะ</Th>
                  <Th>
                    <span className="sr-only">จัดการ</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {site.locations.map((l) => (
                  <tr key={l.id}>
                    <Cell label="รหัส">{l.code}</Cell>
                    <Cell label="ชื่อ">{l.name_th}</Cell>
                    <Cell label="สถานะ">
                      <Status tone={l.is_active ? "neutral" : "warning"}>{activeLabel(l.is_active)}</Status>
                    </Cell>
                    <Cell>
                      <TextLink href={`/settings/locations/${encodeURIComponent(l.code)}`} aria-label={`แก้ไข ${l.code}`}>
                        แก้ไข
                      </TextLink>
                    </Cell>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        <Card>
          <h3 className="mb-6 text-subheading">เพิ่มจุดเก็บ</h3>
          <ActionForm action={createLocation} submitLabel="เพิ่มจุดเก็บ" resetOnSuccess testId="create-location-form">
            <input type="hidden" name="site_id" value={site.id} />
            <div className="grid gap-6 md:grid-cols-2">
              <Field label="รหัสจุดเก็บ" hint="ไม่ซ้ำทั้งระบบ เช่น SIAM-FREEZER">
                <Input name="code" autoComplete="off" />
              </Field>
              <Field label="ชื่อ">
                <Input name="name_th" autoComplete="off" />
              </Field>
            </div>
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>

      <Section title="ประวัติการแก้ไข">
        <AuditTable rows={history} />
      </Section>

      <Section title="ลบ site">
        <Card>
          <p className="mb-6">
            ลบได้เฉพาะ site ที่ยังไม่มีข้อมูลอ้างอิง (จุดเก็บ ผู้ใช้ สต็อก หรือเอกสาร) หากมีแล้วให้ปิดใช้งานแทน
          </p>
          <ActionForm action={deleteSite} submitLabel="ลบ site" variant="secondary" testId="delete-site-form">
            <input type="hidden" name="id" value={site.id} />
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
