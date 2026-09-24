import type { SeedModule } from "../context";

// Item master and unit conversions from mock-data/master.json (ticket 03).
const seed: SeedModule = async ({ sql, mock, log }) => {
  const { items } = mock.master;
  await sql.begin(async (tx) => {
    for (const i of items) {
      await tx`
        insert into public.items (code, name_th, category, base_unit, lot_policy, storage, shelf_life_days,
                                  reorder_point_central, reorder_point_branch)
        values (${i.code}, ${i.name_th}, ${i.category}, ${i.base_unit}, ${i.lot_policy}, ${i.storage},
                ${i.shelf_life_days}, ${i.reorder_point.central}, ${i.reorder_point.branch})
        on conflict (code) do nothing`;
      for (const u of i.units) {
        await tx`
          insert into public.item_units (item_id, unit, to_base)
          select id, ${u.unit}, ${u.to_base} from public.items where code = ${i.code}
          on conflict (item_id, unit) do nothing`;
      }
    }
  });
  log(`${items.length} items, ${items.reduce((n, i) => n + i.units.length, 0)} unit conversions`);
};

export default seed;
