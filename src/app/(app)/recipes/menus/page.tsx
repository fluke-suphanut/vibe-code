import Link from "next/link";
import { Card, EmptyState, Notice, PageHeader, Section, Status, Table, Td, TextLink, Th } from "@/components/ui";
import { ExplodeForm } from "@/features/recipes/explode-form";
import { bangkokLocalToIso, isoToBangkokLocal } from "@/features/recipes/labels";
import { MapMenuForm, NewMenuForm } from "@/features/recipes/menu-forms";
import { explodeMenu, listMenus, listPickerItems, listRecipes, type PosMenu } from "@/features/recipes/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatQty, formatTHB } from "@/lib/format";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function PosMenusPage({ searchParams }: PageProps<"/recipes/menus">) {
  const user = await requireUser();
  const params = await searchParams;
  const isAdmin = hasAnyRole(user, ["admin"]);
  const [menus, recipes, items] = await Promise.all([listMenus(), listRecipes(), listPickerItems()]);
  const unmapped = menus.filter((m) => !m.recipe);
  const recipeChoices = recipes.map((r) => ({ id: r.id, code: r.code, name_th: r.name_th }));

  // Calculator: GET ?menu=&option=&qty=&at= (at is Bangkok datetime-local).
  const menu = one(params.menu);
  const options = many(params.option);
  const qty = one(params.qty) || "1";
  const atLocal = one(params.at) || isoToBangkokLocal(new Date());
  const atIso = bangkokLocalToIso(atLocal);
  const result =
    menu && atIso && Number(qty) > 0 ? await explodeMenu(menu, options, Number(qty), atIso) : null;
  const itemNames = new Map(items.map((i) => [i.code, i.name_th]));
  const recipeOptions = new Map(
    recipes.map((r) => [r.id, r.options.map((o) => ({ code: o.pos_option_code, name_th: o.name_th }))]),
  );

  const recipeCell = (m: PosMenu) =>
    m.recipe ? (
      <Link href={`/recipes/${m.recipe.id}`} className="bg-buttery-highlight px-1 text-aubergine-ink">
        {m.recipe.name_th}
      </Link>
    ) : (
      <Status tone="critical">ยังไม่มีสูตร</Status>
    );

  return (
    <>
      <PageHeader
        title="เมนู POS"
        description={
          <>
            รหัสเมนูที่ POS ส่งมาจับคู่กับสูตรอาหาร เมนูที่ยังไม่มีสูตรจะตัดสต็อกไม่ได้และเข้าคิวรายการผิดพลาด ·{" "}
            <TextLink href="/recipes">กลับไปรายการสูตร</TextLink>
          </>
        }
      />

      <Section title="เมนู POS ที่ยังไม่มีสูตร">
        {unmapped.length === 0 ? (
          <EmptyState>ทุกเมนู POS มีสูตรแล้ว</EmptyState>
        ) : (
          <ul className="space-y-4" aria-label="เมนูที่ยังไม่มีสูตร">
            {unmapped.map((m) => (
              <li key={m.id} data-testid={`unmapped-${m.pos_menu_code}`}>
                <Card className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-8">
                  <div className="mb-4 md:mb-0">
                    <p className="font-medium">
                      {m.pos_menu_code} {m.name_th}
                    </p>
                    <p className="text-table">
                      <Status tone="critical">ยังไม่มีสูตร</Status>
                      {m.price_thb != null && ` · ${formatTHB(m.price_thb)}`}
                    </p>
                  </div>
                  {isAdmin ? (
                    <MapMenuForm code={m.pos_menu_code} recipes={recipeChoices} />
                  ) : (
                    <p className="text-table">ให้ผู้ดูแลระบบจับคู่สูตร</p>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="เมนู POS ทั้งหมด">
        <Table aria-label="เมนู POS">
          <thead>
            <tr>
              <Th>รหัส</Th>
              <Th>เมนู</Th>
              <Th numeric>ราคา</Th>
              <Th>สูตร</Th>
            </tr>
          </thead>
          <tbody>
            {menus.map((m) => (
              <tr key={m.id} data-testid={`menu-${m.pos_menu_code}`}>
                <Td>{m.pos_menu_code}</Td>
                <Td>{m.name_th}</Td>
                <Td numeric>{m.price_thb != null ? formatTHB(m.price_thb) : "—"}</Td>
                <Td className="min-w-64">
                  {recipeCell(m)}
                  {isAdmin && m.recipe && (
                    <details className="mt-2">
                      <summary className="min-h-11 cursor-pointer py-2">เปลี่ยนสูตร</summary>
                      <MapMenuForm code={m.pos_menu_code} recipes={recipeChoices} current={m.recipe.id} />
                    </details>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>

      <Section title="คำนวณวัตถุดิบที่ใช้">
        <p className="mb-6">
          ผลเดียวกับที่ระบบใช้ตัดสต็อกเมื่อ POS ส่งยอดขาย: สูตรเวอร์ชันที่มีผล ณ เวลาขาย และตัวเลือกที่เลือก เป็นหน่วยฐาน
        </p>
        <Card>
          <ExplodeForm
            menus={menus.map((m) => ({
              code: m.pos_menu_code,
              name_th: m.name_th,
              options: m.recipe ? (recipeOptions.get(m.recipe.id) ?? []) : [],
            }))}
            menu={menu}
            options={options}
            qty={qty}
            at={atLocal}
          />
          {result && (
            <div className="mt-8" data-testid="explode-result" aria-live="polite">
              {result.ok ? (
                <>
                  <p className="mb-4">
                    {menu} × {qty} เวลาขาย {formatDateTime(atIso!)} ใช้สูตร{" "}
                    <span className="font-medium">
                      {result.rows[0]?.recipe_code} เวอร์ชัน {result.rows[0]?.version}
                    </span>
                  </p>
                  <Table aria-label="วัตถุดิบที่ใช้">
                    <thead>
                      <tr>
                        <Th>วัตถุดิบ</Th>
                        <Th numeric>ปริมาณ</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((r) => (
                        <tr key={r.item_code} data-testid={`explode-${r.item_code}`}>
                          <Td>
                            {itemNames.get(r.item_code) ?? r.item_code} <span className="text-table">({r.item_code})</span>
                          </Td>
                          <Td numeric>{formatQty(r.qty, r.base_unit)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </>
              ) : (
                <Notice tone="critical">{errorMessage(result.error)}</Notice>
              )}
            </div>
          )}
        </Card>
      </Section>

      {isAdmin && (
        <Section title="เพิ่มเมนู POS">
          <Card>
            <NewMenuForm recipes={recipeChoices} />
          </Card>
        </Section>
      )}
    </>
  );
}
