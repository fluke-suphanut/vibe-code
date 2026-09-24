import { Button, ButtonLink, EmptyState, Input, Notice, PageHeader, Section, Select } from "@/components/ui";
import { isWasteType, WASTE_RECORDER_ROLES, WASTE_TYPE_LABEL, WASTE_TYPES } from "@/features/waste/labels";
import { listWasteRecords, summarizeWaste } from "@/features/waste/queries";
import { WasteSummary, WasteTable } from "@/features/waste/waste-table";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function WastePage({ searchParams }: PageProps<"/waste">) {
  const user = await requireUser();
  const params = await searchParams;
  const typeParam = one(params.type);
  const type = isWasteType(typeParam) ? typeParam : "";
  const from = DATE.test(one(params.from)) ? one(params.from) : "";
  const to = DATE.test(one(params.to)) ? one(params.to) : "";
  const recorded = one(params.recorded);

  // Site filter as on the stock page: an accessible code, "all" (multi-site users), or the working site.
  const siteParam = one(params.site);
  const multiSite = user.sites.length > 1;
  const current = await getCurrentSite(user);
  const site = siteParam === "all" && multiSite ? null : (user.sites.find((s) => s.code === siteParam) ?? current);

  const records = await listWasteRecords({ siteId: site?.id ?? null, type, from, to });
  const summary = summarizeWaste(records);
  const canRecord = hasAnyRole(user, WASTE_RECORDER_ROLES);

  return (
    <>
      <PageHeader
        title="ของเสีย"
        description="ของเสียรายล็อต พร้อมประเภท เหตุผล และมูลค่าที่คิดจากต้นทุนของล็อตนั้น"
        actions={
          canRecord && (
            <ButtonLink href={site ? `/waste/new?site=${site.code}` : "/waste/new"}>บันทึกของเสีย</ButtonLink>
          )
        }
      />
      {recorded && <Notice>บันทึกของเสีย {recorded} แล้ว ยอดล็อตลดลงตามจำนวนที่บันทึก</Notice>}
      <Section>
        <form
          role="search"
          aria-label="กรองของเสีย"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-[14rem_14rem_1fr_1fr_auto] lg:items-end"
        >
          <label className="block">
            <span className="mb-2 block font-medium">site</span>
            <Select name="site" defaultValue={site?.code ?? "all"}>
              {multiSite && <option value="all">ทุก site</option>}
              {user.sites.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name_th}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-2 block font-medium">ประเภท</span>
            <Select name="type" defaultValue={type}>
              <option value="">ทุกประเภท</option>
              {WASTE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {WASTE_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-2 block font-medium">ตั้งแต่วันที่</span>
            <Input name="from" type="date" defaultValue={from} />
          </label>
          <label className="block">
            <span className="mb-2 block font-medium">ถึงวันที่</span>
            <Input name="to" type="date" defaultValue={to} />
          </label>
          <Button type="submit" variant="secondary">
            กรอง
          </Button>
        </form>
      </Section>

      {records.length === 0 ? (
        <EmptyState>ไม่พบรายการของเสียที่ตรงกับตัวกรอง</EmptyState>
      ) : (
        <>
          <Section title="สรุปตามประเภท">
            <WasteSummary {...summary} />
          </Section>
          <Section title={`รายการ (${records.length})`}>
            <WasteTable records={records} showSite={!site} />
          </Section>
        </>
      )}
    </>
  );
}
