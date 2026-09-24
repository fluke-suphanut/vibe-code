import { Button, ButtonLink, Input, PageHeader, Section, Select } from "@/components/ui";
import { ItemsTable } from "@/features/items/items-table";
import { categoriesOf, filterItems, listItems } from "@/features/items/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function ItemsPage({ searchParams }: PageProps<"/items">) {
  const user = await requireUser();
  const params = await searchParams;
  const q = one(params.q);
  const category = one(params.category);

  const all = await listItems();
  const categories = categoriesOf(all);
  const items = filterItems(all, { q, category });
  const isAdmin = hasAnyRole(user, ["admin"]);

  return (
    <>
      <PageHeader
        title="วัตถุดิบ"
        description="หน่วยฐาน หน่วยแปลง กติกาล็อต จุดสั่งซื้อ และอายุเก็บของวัตถุดิบทุกรายการ ยอดสต็อกทั้งระบบเก็บเป็นหน่วยฐาน"
        actions={isAdmin && <ButtonLink href="/items/new">เพิ่มวัตถุดิบ</ButtonLink>}
      />
      <Section>
        <form role="search" className="mb-8 grid gap-4 md:grid-cols-[1fr_16rem_auto] md:items-end">
          <label className="block">
            <span className="mb-2 block font-medium">ค้นหา</span>
            <Input name="q" type="search" defaultValue={q} placeholder="ชื่อ รหัส หรือหน่วย" />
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
          <Button type="submit" variant="secondary">
            ค้นหา
          </Button>
        </form>
        <p className="mb-4" data-testid="item-count">
          {items.length === all.length ? `ทั้งหมด ${all.length} รายการ` : `พบ ${items.length} จาก ${all.length} รายการ`}
        </p>
        <ItemsTable items={items} />
      </Section>
    </>
  );
}
