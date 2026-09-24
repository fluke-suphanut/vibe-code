import { notFound } from "next/navigation";
import { Card, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { ItemForm } from "@/features/items/item-form";
import { baseUnitLabel, LOT_POLICY_LABEL, STORAGE_LABEL } from "@/features/items/labels";
import { categoriesOf, getItem, listItems } from "@/features/items/queries";
import { AddUnitForm, ConversionPreview, UnitRow } from "@/features/items/unit-forms";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatNumber, formatQty } from "@/lib/format";
import type { BaseUnit } from "@/lib/units";

export default async function ItemPage({ params, searchParams }: PageProps<"/items/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { created } = await searchParams;
  const item = await getItem(id);
  if (!item) notFound();
  const isAdmin = hasAnyRole(user, ["admin"]);
  const base = item.base_unit as BaseUnit;
  const categories = isAdmin ? categoriesOf(await listItems()) : [];

  return (
    <>
      <PageHeader
        title={item.name_th}
        description={
          <>
            {item.code} · {item.category} · หน่วยฐาน {baseUnitLabel(base)}{" "}
            {!item.is_active && <Status tone="warning">ปิดใช้งาน</Status>}
            <span className="mt-2 block">
              <TextLink href="/items">กลับไปรายการวัตถุดิบ</TextLink>
            </span>
          </>
        }
      />
      {created && <Notice>เพิ่มวัตถุดิบแล้ว เพิ่มหน่วยแปลงด้านล่างได้เลย</Notice>}

      <Section title="หน่วยแปลง">
        <p className="mb-4">
          ทุกจำนวนแปลงเป็น {baseUnitLabel(base)} ก่อนบันทึก หน่วยที่ไม่มีในรายการนี้จะถูกปฏิเสธ ไม่นับเป็นศูนย์
        </p>
        <Card>
          <ul aria-label="หน่วยแปลง">
            <li className="border-b border-hairline-mist py-4 text-table tabular-nums" data-testid="unit-base">
              หน่วยฐาน <span className="font-medium">{baseUnitLabel(base)}</span> ไม่ต้องแปลง
            </li>
            {item.item_units.map((u) => (
              <UnitRow key={u.id} itemId={item.id} baseUnit={base} unit={u} canEdit={isAdmin} />
            ))}
          </ul>
          {isAdmin && (
            <div className="mt-8">
              <h3 className="mb-4 text-subheading">เพิ่มหน่วยแปลง</h3>
              <AddUnitForm itemId={item.id} baseUnit={base} />
            </div>
          )}
        </Card>
      </Section>

      <Section title="ทดลองแปลงหน่วย">
        <Card>
          <ConversionPreview
            item={{ base_unit: base, units: item.item_units.map((u) => ({ unit: u.unit, to_base: u.to_base })) }}
          />
        </Card>
      </Section>

      <Section title="ข้อมูลวัตถุดิบ">
        <Card>
          {isAdmin ? (
            <ItemForm item={item} categories={categories} />
          ) : (
            <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              {[
                ["กติกาล็อต", LOT_POLICY_LABEL[item.lot_policy]],
                ["การจัดเก็บ", STORAGE_LABEL[item.storage]],
                ["อายุเก็บ", `${formatNumber(item.shelf_life_days)} วัน`],
                ["จุดสั่งซื้อ คลังกลาง", formatQty(item.reorder_point_central, base)],
                ["จุดสั่งซื้อ แต่ละสาขา", formatQty(item.reorder_point_branch, base)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-medium">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </Section>
    </>
  );
}
