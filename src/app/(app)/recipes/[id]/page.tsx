import { notFound } from "next/navigation";
import { Card, EmptyState, Notice, PageHeader, Section, Status, Table, Td, TextLink, Th } from "@/components/ui";
import {
  describeAdjustment,
  describeQty,
  isoToBangkokLocal,
  nextBangkokMidnight,
  VERSION_STATUS_LABEL,
  versionStatuses,
  type VersionStatus,
} from "@/features/recipes/labels";
import { getRecipe, listPickerItems, type RecipeVersion } from "@/features/recipes/queries";
import { DeleteOptionButton, OptionForm, VersionForm, type IngredientRow } from "@/features/recipes/recipe-forms";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDateTime, formatTHB } from "@/lib/format";

const STATUS_TONE: Record<VersionStatus, "neutral" | "warning"> = {
  current: "neutral",
  pending: "warning",
  retired: "neutral",
};

const rowsOf = (v: RecipeVersion | undefined): IngredientRow[] =>
  (v?.ingredients ?? []).map((g) => ({ item: g.item.code, qty: String(g.entered_qty), unit: g.entered_unit }));

export default async function RecipePage({ params, searchParams }: PageProps<"/recipes/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { created } = await searchParams;
  const recipe = await getRecipe(id);
  if (!recipe) notFound();
  const isAdmin = hasAnyRole(user, ["admin"]);
  const items = isAdmin ? await listPickerItems() : [];

  const now = new Date();
  const status = versionStatuses(recipe.versions, now);
  const latest = recipe.versions[0];
  // Default start for a new version: the next Bangkok midnight after now and after the latest version.
  const nextStart = [nextBangkokMidnight(now), latest && nextBangkokMidnight(new Date(latest.effective_from))]
    .filter(Boolean)
    .sort()
    .at(-1)!;

  return (
    <>
      <PageHeader
        title={recipe.name_th}
        description={
          <>
            {recipe.code} · {recipe.versions.length} เวอร์ชัน
            <span className="mt-2 block">
              <TextLink href="/recipes">กลับไปรายการสูตร</TextLink>
            </span>
          </>
        }
      />
      {created && <Notice>เพิ่มสูตรแล้ว ใส่ส่วนผสมของเวอร์ชันแรกด้านล่าง</Notice>}

      <Section title="เวอร์ชันสูตร">
        {recipe.versions.length === 0 && <EmptyState>ยังไม่มีเวอร์ชัน เมนูที่ใช้สูตรนี้จะตัดสต็อกไม่ได้</EmptyState>}
        <div className="space-y-8">
          {recipe.versions.map((v) => {
            const s = status.get(v.id)!;
            return (
              <Card key={v.id} data-testid={`version-${v.version}`}>
                <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-2">
                  <h3 className="text-subheading">เวอร์ชัน {v.version}</h3>
                  <Status tone={STATUS_TONE[s]}>{VERSION_STATUS_LABEL[s]}</Status>
                  <span className="text-table">เริ่มใช้ {formatDateTime(v.effective_from)}</span>
                </div>
                {v.change_reason && <p className="mb-4">เหตุผล: {v.change_reason}</p>}
                <Table aria-label={`ส่วนผสม เวอร์ชัน ${v.version}`}>
                  <thead>
                    <tr>
                      <Th>วัตถุดิบ</Th>
                      <Th numeric>ต่อ 1 จาน</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.ingredients.map((g) => (
                      <tr key={g.id}>
                        <Td>
                          {g.item.name_th} <span className="block text-table">{g.item.code}</span>
                        </Td>
                        <Td numeric>{describeQty(g.qty, g.item.base_unit, g.entered_qty, g.entered_unit)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {isAdmin &&
                  (s === "pending" ? (
                    <details className="mt-6">
                      <summary className="min-h-11 cursor-pointer py-2 font-medium">แก้ไขเวอร์ชันนี้ (ยังไม่เริ่มใช้)</summary>
                      <div className="mt-4">
                        <VersionForm
                          recipeId={recipe.id}
                          versionId={v.id}
                          items={items}
                          initial={rowsOf(v)}
                          effectiveFrom={isoToBangkokLocal(v.effective_from)}
                          minEffectiveFrom={isoToBangkokLocal(now)}
                          changeReason={v.change_reason ?? ""}
                          reasonRequired={v.version > 1}
                          label={`บันทึกเวอร์ชัน ${v.version}`}
                        />
                      </div>
                    </details>
                  ) : (
                    <p className="mt-4 text-table">เริ่มใช้แล้ว แก้ไขไม่ได้ เปลี่ยนสูตรด้วยการสร้างเวอร์ชันใหม่</p>
                  ))}
              </Card>
            );
          })}
        </div>
      </Section>

      {isAdmin && (
        <Section title="สร้างเวอร์ชันใหม่">
          <Card>
            <p className="mb-6">
              {latest
                ? `เริ่มจากส่วนผสมของเวอร์ชัน ${latest.version} แก้เฉพาะที่เปลี่ยน เวอร์ชันเดิมยังใช้กับการขายก่อนวันเริ่มใช้`
                : "เวอร์ชันแรกของสูตรนี้"}
            </p>
            <VersionForm
              recipeId={recipe.id}
              items={items}
              initial={rowsOf(latest)}
              effectiveFrom={isoToBangkokLocal(nextStart)}
              minEffectiveFrom={isoToBangkokLocal(now)}
              reasonRequired={!!latest}
              label="สร้างเวอร์ชันใหม่"
            />
          </Card>
        </Section>
      )}

      <Section title="ตัวเลือกเมนู">
        <p className="mb-6">ตัวเลือกจาก POS ปรับส่วนผสมต่อจานตามลำดับที่ส่งมา และใช้กับทุกเวอร์ชันของสูตร</p>
        {recipe.options.length === 0 && <EmptyState>สูตรนี้ไม่มีตัวเลือก</EmptyState>}
        <div className="space-y-8">
          {recipe.options.map((o) => (
            <Card key={o.id} data-testid={`option-${o.pos_option_code}`}>
              <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-2">
                <h3 className="text-subheading">{o.name_th}</h3>
                <span className="text-table">
                  {o.pos_option_code} · {Number(o.price_thb) ? `+${formatTHB(o.price_thb)}` : "ไม่มีค่าใช้จ่ายเพิ่ม"}
                </span>
              </div>
              <ul className="list-inside list-disc">
                {o.adjustments.map((a) => (
                  <li key={a.position}>{describeAdjustment(a)}</li>
                ))}
              </ul>
              {isAdmin && (
                <>
                  <details className="mt-6">
                    <summary className="min-h-11 cursor-pointer py-2 font-medium">แก้ไขตัวเลือก {o.pos_option_code}</summary>
                    <div className="mt-4">
                      <OptionForm
                        recipeId={recipe.id}
                        items={items}
                        option={{
                          pos_option_code: o.pos_option_code,
                          name_th: o.name_th,
                          price_thb: o.price_thb,
                          adjustments: o.adjustments.map((a) => ({
                            type: a.type,
                            item: a.item.code,
                            to: a.replace?.code ?? "",
                            qty: a.entered_qty == null ? "" : String(a.entered_qty),
                            unit: a.entered_unit ?? a.item.base_unit,
                          })),
                        }}
                      />
                    </div>
                  </details>
                  <div className="mt-4">
                    <DeleteOptionButton recipeId={recipe.id} optionId={o.id} code={o.pos_option_code} />
                  </div>
                </>
              )}
            </Card>
          ))}
          {isAdmin && (
            <Card>
              <h3 className="mb-6 text-subheading">เพิ่มตัวเลือก</h3>
              <OptionForm recipeId={recipe.id} items={items} />
            </Card>
          )}
        </div>
      </Section>

      <Section title="เมนู POS ที่ใช้สูตรนี้">
        {recipe.menus.length ? (
          <ul className="space-y-2" data-testid="recipe-menus">
            {recipe.menus.map((m) => (
              <li key={m.id}>
                {m.pos_menu_code} {m.name_th}
                {m.price_thb != null && ` · ${formatTHB(m.price_thb)}`}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>ยังไม่มีเมนู POS ที่ใช้สูตรนี้</EmptyState>
        )}
        <p className="mt-4">
          <TextLink href="/recipes/menus">จัดการการจับคู่เมนู POS</TextLink>
        </p>
      </Section>
    </>
  );
}
