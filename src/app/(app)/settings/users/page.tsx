import { ButtonLink, PageHeader, Section, Status, Table, TextLink, Th } from "@/components/ui";
import { Cell, stackedTable } from "@/features/settings/stacked";
import { activeLabel, ROLE_LABEL } from "@/features/settings/labels";
import { listSites, listUsers } from "@/features/settings/queries";

export default async function UsersSettingsPage() {
  const [users, sites] = await Promise.all([listUsers(), listSites()]);
  const siteName = new Map(sites.map((s) => [s.id, s.name_th]));
  return (
    <>
      <PageHeader
        title="ผู้ใช้และบทบาท"
        description="บทบาทกำหนดสิ่งที่ทำได้ ส่วน site กำหนดข้อมูลที่เห็น"
        actions={<ButtonLink href="/settings/users/new">เพิ่มผู้ใช้</ButtonLink>}
      />
      <Section>
        <Table data-testid="users-table" className={stackedTable}>
          <thead>
            <tr>
              <Th>ชื่อ</Th>
              <Th>อีเมล</Th>
              <Th>บทบาท</Th>
              <Th>site</Th>
              <Th>สถานะ</Th>
              <Th>
                <span className="sr-only">จัดการ</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <Cell label="ชื่อ">{u.name_th}</Cell>
                <Cell label="อีเมล" className="break-all">{u.email}</Cell>
                <Cell label="บทบาท">{u.roles.map((r) => ROLE_LABEL[r]).join(", ")}</Cell>
                <Cell label="site">{u.all_sites ? "ทุก site" : u.siteIds.map((id) => siteName.get(id) ?? id).join(", ")}</Cell>
                <Cell label="สถานะ">
                  <Status tone={u.is_active ? "neutral" : "warning"}>{activeLabel(u.is_active)}</Status>
                </Cell>
                <Cell>
                  <TextLink href={`/settings/users/${u.id}`} aria-label={`แก้ไข ${u.name_th}`}>
                    แก้ไข
                  </TextLink>
                </Cell>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </>
  );
}
