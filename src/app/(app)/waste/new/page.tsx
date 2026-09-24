import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Button, Card, EmptyState, PageHeader, Section, Select, TextLink } from "@/components/ui";
import { WASTE_RECORDER_ROLES } from "@/features/waste/labels";
import { listWasteLots } from "@/features/waste/queries";
import { WasteForm } from "@/features/waste/waste-form";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewWastePage({ searchParams }: PageProps<"/waste/new">) {
  const user = await requireUser();
  if (!hasAnyRole(user, WASTE_RECORDER_ROLES)) notFound();
  const params = await searchParams;

  // Waste is recorded against one site's lots: the chosen site, else the working site, else the first.
  const current = await getCurrentSite(user);
  const site = user.sites.find((s) => s.code === one(params.site)) ?? current ?? user.sites[0];
  const lots = site ? await listWasteLots(site.id) : [];

  return (
    <>
      <PageHeader
        title="บันทึกของเสีย"
        description={
          <>
            เลือกล็อตที่เสีย ระบบลดยอดล็อตนั้นและคิดมูลค่าจากต้นทุนของล็อต ·{" "}
            <TextLink href="/waste">กลับไปรายการของเสีย</TextLink>
          </>
        }
      />
      {user.sites.length > 1 && site && (
        <Section>
          <form aria-label="เลือก site" className="flex flex-wrap items-end gap-4">
            <label className="block min-w-64">
              <span className="mb-2 block font-medium">site</span>
              <Select name="site" defaultValue={site.code}>
                {user.sites.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name_th}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" variant="secondary">
              เปลี่ยน site
            </Button>
          </form>
        </Section>
      )}
      {!site ? (
        <EmptyState>คุณยังไม่มีสิทธิ์ใน site ใด</EmptyState>
      ) : lots.length === 0 ? (
        <EmptyState>{site.name_th} ไม่มีล็อตที่มียอดคงเหลือ</EmptyState>
      ) : (
        <Section title={site.name_th}>
          <Card>
            <WasteForm
              key={site.id}
              lots={lots}
              idempotencyKey={randomUUID()}
              initialLotId={one(params.lot) || undefined}
            />
          </Card>
        </Section>
      )}
    </>
  );
}
