import Link from "next/link";
import { RecipeCover } from "@/components/thumbs";
import { ButtonLink, EmptyState, Notice, PageHeader, Section, Status, TextLink } from "@/components/ui";
import { VERSION_STATUS_LABEL, versionStatuses } from "@/features/recipes/labels";
import { listMenus, listRecipes } from "@/features/recipes/queries";
import { hasAnyRole, requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

// A table from 1024px; below that each recipe stacks into a labelled card (like the items list).
const plainCell = "block px-0 py-1 lg:table-cell lg:border-b lg:border-hairline-mist lg:px-3 lg:py-3 lg:align-top";
const cell = `${plainCell} before:mr-2 before:font-medium before:content-[attr(data-label)] lg:before:content-none`;
const head = "border-b border-aubergine-ink px-3 py-3 text-left font-medium";

export default async function RecipesPage() {
  const user = await requireUser();
  const [recipes, menus] = await Promise.all([listRecipes(), listMenus()]);
  const unmapped = menus.filter((m) => !m.recipe);
  const isAdmin = hasAnyRole(user, ["admin"]);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="สูตรอาหาร"
        description="ส่วนผสมต่อจานเป็นหน่วยฐาน แยกตามเวอร์ชันและวันเริ่มใช้ การขายแต่ละรายการใช้สูตรเวอร์ชันที่มีผล ณ เวลาขาย"
        actions={
          <>
            <ButtonLink href="/recipes/menus" variant="secondary">
              เมนู POS
            </ButtonLink>
            {isAdmin && <ButtonLink href="/recipes/new">เพิ่มสูตร</ButtonLink>}
          </>
        }
      />

      {unmapped.length > 0 && (
        <Notice tone="warning">
          <span data-testid="unmapped-count">เมนู POS ที่ยังไม่มีสูตร {unmapped.length} รายการ</span>:{" "}
          {unmapped.map((m) => `${m.pos_menu_code} ${m.name_th}`).join(", ")} — ขายแล้วจะเข้าคิวรายการผิดพลาด{" "}
          <TextLink href="/recipes/menus" className="underline underline-offset-4">
            จับคู่สูตร
          </TextLink>
        </Notice>
      )}

      <Section>
        {recipes.length === 0 ? (
          <EmptyState>ยังไม่มีสูตร</EmptyState>
        ) : (
          <table className="block w-full border-collapse text-table tabular-nums lg:table">
            <thead className="hidden lg:table-header-group">
              <tr>
                <th className={head}>สูตร</th>
                <th className={head}>เวอร์ชันที่ใช้อยู่</th>
                <th className={head}>เวอร์ชันถัดไป</th>
                <th className={`${head} text-right`}>ส่วนผสม</th>
                <th className={head}>ตัวเลือก</th>
                <th className={head}>เมนู POS</th>
              </tr>
            </thead>
            <tbody className="block lg:table-row-group">
              {recipes.map((r) => {
                const status = versionStatuses(r.versions, now);
                const current = r.versions.find((v) => status.get(v.id) === "current");
                const pending = r.versions.filter((v) => status.get(v.id) === "pending").at(-1);
                return (
                  <tr
                    key={r.id}
                    data-testid={`recipe-${r.code}`}
                    className="mb-4 block bg-linen-card p-4 md:grid md:grid-cols-2 md:gap-x-8 lg:mb-0 lg:table-row lg:bg-transparent lg:p-0"
                  >
                    <td className={`${plainCell} md:col-span-2`}>
                      <div className="flex items-center gap-3">
                        <RecipeCover code={r.code} width={88} />
                        <div className="min-w-0">
                          <Link href={`/recipes/${r.id}`} className="bg-buttery-highlight px-1 font-medium text-aubergine-ink">
                            {r.name_th}
                          </Link>
                          <span className="block text-table">{r.code}</span>
                        </div>
                      </div>
                    </td>
                    <td className={cell} data-label="ใช้อยู่:">
                      {current ? (
                        <>
                          เวอร์ชัน {current.version}
                          <span className="block text-table">ตั้งแต่ {formatDateTime(current.effective_from)}</span>
                        </>
                      ) : (
                        <Status tone="critical">ยังไม่มีเวอร์ชันที่ใช้ได้</Status>
                      )}
                    </td>
                    <td className={cell} data-label="ถัดไป:">
                      {pending ? (
                        <>
                          <Status tone="warning">
                            เวอร์ชัน {pending.version} {VERSION_STATUS_LABEL.pending}
                          </Status>
                          <span className="block text-table">{formatDateTime(pending.effective_from)}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className={`${cell} lg:text-right`} data-label="ส่วนผสม:">
                      {current ? `${current.ingredients.length} รายการ` : "—"}
                    </td>
                    <td className={cell} data-label="ตัวเลือก:">
                      {r.options.length ? r.options.map((o) => o.name_th).join(", ") : "—"}
                    </td>
                    <td className={cell} data-label="เมนู POS:">
                      {r.menus.length ? r.menus.map((m) => m.pos_menu_code).join(", ") : <Status tone="warning">ยังไม่จับคู่</Status>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
    </>
  );
}
