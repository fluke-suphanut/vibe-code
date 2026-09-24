import { Button, EmptyState, Input, PageHeader, Section, Select } from "@/components/ui";
import { EXPIRY_FILTERS, type ExpiryStatus } from "@/features/stock/labels";
import { groupLots } from "@/features/stock/group";
import { filterLots, listLotBalances, lotCategories } from "@/features/stock/queries";
import { StockTable } from "@/features/stock/stock-table";
import { requireUser } from "@/lib/auth";
import { getCurrentSite } from "@/lib/site";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const STATUSES = new Set(EXPIRY_FILTERS.map((f) => f.value));

export default async function StockPage({ searchParams }: PageProps<"/stock">) {
  const user = await requireUser();
  const params = await searchParams;
  const q = one(params.q);
  const category = one(params.category);
  const statusParam = one(params.status);
  const status = (STATUSES.has(statusParam as ExpiryStatus) ? statusParam : "") as ExpiryStatus | "";
  const includeEmpty = one(params.empty) === "1";

  // Site filter: an accessible site code, "all" (multi-site users), or the working site by default.
  const siteParam = one(params.site);
  const multiSite = user.sites.length > 1;
  const current = await getCurrentSite(user);
  const site = siteParam === "all" && multiSite ? null : (user.sites.find((s) => s.code === siteParam) ?? current);

  const all = await listLotBalances({ siteId: site?.id ?? null, includeEmpty });
  const categories = lotCategories(all);
  const lots = filterLots(all, { category, q, status });
  const groups = groupLots(lots);
  const itemCount = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <>
      <PageHeader
        title="สต็อกและล็อต"
        description="ยอดคงเหลือรายล็อตตามที่ตั้ง พร้อมวันหมดอายุ ยอดพร้อมใช้ = คงเหลือ − จอง ไม่รวมของระหว่างขนส่ง ล็อตเรียงตามลำดับที่ระบบตัด (FEFO/FIFO)"
      />
      <Section>
        <form
          role="search"
          aria-label="กรองสต็อก"
          className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(10rem,13rem)_minmax(10rem,13rem)_minmax(9rem,11rem)_minmax(12rem,1fr)] xl:grid-cols-[13rem_13rem_11rem_minmax(14rem,1fr)_auto] lg:items-end"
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
            <span className="mb-2 block font-medium">หมวด</span>
            <Select name="category" defaultValue={category}>
              <option value="">ทุกหมวด</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-2 block font-medium">สถานะ</span>
            <Select name="status" defaultValue={status}>
              {EXPIRY_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-2 block font-medium">ค้นหา</span>
            <Input name="q" type="search" defaultValue={q} placeholder="ชื่อวัตถุดิบ รหัส หรือเลขล็อต" />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="empty" value="1" defaultChecked={includeEmpty} className="size-5" />
              <span>รวมล็อตที่หมดแล้ว</span>
            </label>
            <Button type="submit" variant="secondary">
              กรอง
            </Button>
          </div>
        </form>
        <p className="mb-4" data-testid="stock-count">
          {itemCount} วัตถุดิบ · {lots.length} ล็อต
        </p>
      </Section>

      {groups.length === 0 && <EmptyState>ไม่พบล็อตที่ตรงกับตัวกรอง</EmptyState>}
      {groups.map((g) => (
        <Section key={g.siteId} title={g.siteName}>
          <StockTable items={g.items} label={`สต็อก ${g.siteName}`} />
        </Section>
      ))}
    </>
  );
}
