import { Card, Field, Input, PageHeader, Section, Select, Status, Table, TextLink, Th } from "@/components/ui";
import { createSite } from "@/features/settings/actions";
import { AuditTable } from "@/features/settings/audit-table";
import { ActionForm, Checkbox, ReasonField } from "@/features/settings/forms";
import { Cell, stackedTable } from "@/features/settings/stacked";
import { activeLabel, SITE_TYPE_LABEL } from "@/features/settings/labels";
import { listAudit, listSites } from "@/features/settings/queries";

export default async function SitesSettingsPage() {
  const [sites, history] = await Promise.all([listSites(), listAudit({ entity: "site", limit: 10 })]);
  return (
    <>
      <PageHeader title="สาขาและจุดเก็บ" description="คลังกลาง สาขา และจุดเก็บภายในแต่ละ site" />

      <Section title="site ทั้งหมด">
        <Table data-testid="sites-table" className={stackedTable}>
          <thead>
            <tr>
              <Th>รหัส</Th>
              <Th>ชื่อ</Th>
              <Th>ประเภท</Th>
              <Th numeric>จุดเก็บ</Th>
              <Th>สถานะ</Th>
              <Th>
                <span className="sr-only">จัดการ</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {sites.map((s) => (
              <tr key={s.id}>
                <Cell label="รหัส">{s.code}</Cell>
                <Cell label="ชื่อ">
                  {s.name_th}
                  {s.is_pilot && <span className="ml-2 text-table">(นำร่อง)</span>}
                </Cell>
                <Cell label="ประเภท">{SITE_TYPE_LABEL[s.type]}</Cell>
                <Cell label="จุดเก็บ" numeric>{s.locations.filter((l) => l.is_active).length} แห่ง</Cell>
                <Cell label="สถานะ">
                  <Status tone={s.is_active ? "neutral" : "warning"}>{activeLabel(s.is_active)}</Status>
                </Cell>
                <Cell>
                  <TextLink href={`/settings/sites/${encodeURIComponent(s.code)}`} aria-label={`แก้ไข ${s.name_th}`}>
                    แก้ไข
                  </TextLink>
                </Cell>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>

      <Section title="เพิ่ม site">
        <Card>
          <ActionForm action={createSite} submitLabel="เพิ่ม site" resetOnSuccess testId="create-site-form">
            <div className="grid gap-6 md:grid-cols-2">
              <Field label="รหัส site" hint="ตัวอักษรอังกฤษพิมพ์ใหญ่ ตัวเลข และขีด เช่น BR-RAMA9">
                <Input name="code" autoComplete="off" />
              </Field>
              <Field label="ชื่อ">
                <Input name="name_th" autoComplete="off" />
              </Field>
              <Field label="ประเภท">
                <Select name="type" defaultValue="branch">
                  <option value="branch">{SITE_TYPE_LABEL.branch}</option>
                  <option value="central">{SITE_TYPE_LABEL.central}</option>
                </Select>
              </Field>
              <Field label="เขตเวลา">
                <Input name="timezone" defaultValue="Asia/Bangkok" autoComplete="off" />
              </Field>
            </div>
            <Checkbox name="is_pilot" label="สาขานำร่อง" />
            <ReasonField />
          </ActionForm>
        </Card>
      </Section>

      <Section
        title="ประวัติการแก้ไข site ล่าสุด"
        actions={<TextLink href="/settings/history?entity=site">ดูทั้งหมด</TextLink>}
      >
        <AuditTable rows={history} />
      </Section>
    </>
  );
}
