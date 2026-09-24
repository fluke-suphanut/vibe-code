import type { SeedModule } from "../context";

// Recipes with versions, options and POS menus from mock-data/recipes.json (ticket 06).
// Quantities in recipes.json are already base units, so each ingredient is entered in its base unit.
const seed: SeedModule = async ({ sql, mock, log }) => {
  const { recipes, menus } = mock.recipes;
  await sql.begin(async (tx) => {
    for (const r of recipes) {
      await tx`insert into public.recipes (code, name_th) values (${r.code}, ${r.name_th}) on conflict (code) do nothing`;
      for (const v of r.versions) {
        await tx`
          insert into public.recipe_versions (recipe_id, version, effective_from, change_reason)
          select id, ${v.version}, ${v.effective_from}, ${v.change_reason ?? null} from public.recipes where code = ${r.code}
          on conflict (recipe_id, version) do nothing`;
        for (const g of v.ingredients) {
          await tx`
            insert into public.recipe_ingredients (recipe_version_id, item_id, qty, entered_qty, entered_unit)
            select v.id, i.id, ${g.qty}, ${g.qty}, i.base_unit::text
              from public.recipe_versions v join public.recipes r on r.id = v.recipe_id, public.items i
             where r.code = ${r.code} and v.version = ${v.version} and i.code = ${g.item}
            on conflict (recipe_version_id, item_id) do nothing`;
        }
      }
      for (const o of r.options) {
        await tx`
          insert into public.recipe_options (recipe_id, pos_option_code, name_th, price_thb)
          select id, ${o.pos_option_code}, ${o.name_th}, ${o.price_thb} from public.recipes where code = ${r.code}
          on conflict (recipe_id, pos_option_code) do nothing`;
        for (const [n, a] of o.adjustments.entries()) {
          const item = a.type === "replace" ? a.from : a.item;
          const replaceWith = a.type === "replace" ? a.to : null;
          const qty = a.type === "add" ? a.qty : null;
          await tx`
            insert into public.recipe_option_adjustments
                   (recipe_option_id, position, type, item_id, replace_item_id, qty, entered_qty, entered_unit)
            select o.id, ${n + 1}, ${a.type}, i.id, (select id from public.items where code = ${replaceWith}),
                   ${qty}, ${qty}, case when ${qty}::numeric is null then null else i.base_unit::text end
              from public.recipe_options o join public.recipes r on r.id = o.recipe_id, public.items i
             where r.code = ${r.code} and o.pos_option_code = ${o.pos_option_code} and i.code = ${item}
            on conflict (recipe_option_id, position) do nothing`;
        }
      }
    }
    for (const m of menus) {
      await tx`
        insert into public.pos_menus (pos_menu_code, name_th, price_thb, recipe_id)
        values (${m.pos_menu_code}, ${m.name_th}, ${m.price_thb}, (select id from public.recipes where code = ${m.recipe}))
        on conflict (pos_menu_code) do nothing`;
    }
  });
  const unmapped = menus.filter((m) => !m.recipe).length;
  log(
    `${recipes.length} recipes, ${recipes.reduce((n, r) => n + r.versions.length, 0)} versions, ` +
      `${recipes.reduce((n, r) => n + r.options.length, 0)} options, ${menus.length} POS menus (${unmapped} unmapped)`,
  );
};

export default seed;
