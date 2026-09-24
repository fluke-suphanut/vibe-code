import Link from "next/link";
import { PageHeader, Section } from "@/components/ui";
import { AuditTable } from "@/features/settings/audit-table";
import { listAudit, SETTINGS_ENTITIES, type SettingsEntity } from "@/features/settings/queries";

const FILTERS: { entity?: SettingsEntity; label: string }[] = [
  { label: "ทั้งหมด" },
  { entity: "site", label: "site" },
  { entity: "location", label: "จุดเก็บ" },
  { entity: "app_user", label: "ผู้ใช้" },
];

export default async function SettingsHistoryPage({ searchParams }: PageProps<"/settings/history">) {
  const { entity: raw } = await searchParams;
  const entity = SETTINGS_ENTITIES.find((e) => e === raw);
  const rows = await listAudit({ entity });
  return (
    <>
      <PageHeader title="ประวัติการแก้ไข" description="ทุกการแก้ไขการตั้งค่า พร้อมผู้ทำ เวลา เหตุผล และค่าก่อน/หลัง" />
      <nav aria-label="กรองประวัติ" className="mb-8 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const current = f.entity === entity;
          return (
            <Link
              key={f.label}
              href={f.entity ? `/settings/history?entity=${f.entity}` : "/settings/history"}
              aria-current={current ? "page" : undefined}
              className={
                "inline-flex min-h-11 items-center border px-4 " +
                (current ? "border-aubergine-ink bg-aubergine-ink text-paper-white" : "border-aubergine-ink")
              }
            >
              {f.label}
            </Link>
          );
        })}
      </nav>
      <Section>
        <AuditTable rows={rows} />
      </Section>
    </>
  );
}
