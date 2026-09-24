import { mockUserId } from "../../../mock-data";
import type { SeedModule } from "../context";

// Suppliers, supplier prices (mock-data/master.json) and the five baseline purchase orders
// (mock-data/documents.json) in their documented states (ticket 05). Units are converted with
// public.to_base, so a purchase unit the item master does not know fails the seed.
const seed: SeedModule = async ({ sql, mock, log }) => {
  const { suppliers, supplier_prices } = mock.master;
  const { purchase_orders } = mock.documents;

  await sql.begin(async (tx) => {
    for (const s of suppliers) {
      await tx`
        insert into public.suppliers (code, name_th, contact, lead_time_days)
        values (${s.code}, ${s.name_th}, ${s.contact}, ${s.lead_time_days})
        on conflict (code) do nothing`;
    }
    for (const p of supplier_prices) {
      await tx`
        insert into public.supplier_prices (supplier_id, item_id, purchase_unit, price_thb, min_order_qty)
        select s.id, i.id, ${p.purchase_unit}, ${p.price_thb}, ${p.min_order_qty}
          from public.suppliers s, public.items i
         where s.code = ${p.supplier} and i.code = ${p.item}
           and public.to_base(i.id, 1, ${p.purchase_unit}) > 0
        on conflict (supplier_id, item_id, purchase_unit) do nothing`;
    }

    for (const po of purchase_orders) {
      const creator = mockUserId(po.created_by);
      const submitted = po.status !== "draft";
      const [row] = await tx`
        insert into public.purchase_orders (
          code, site_id, supplier_id, status, reason, expected_on,
          created_by, created_at, updated_by, updated_at, submitted_by, submitted_at,
          approved_by, approved_at, rejected_by, rejected_at, rejection_reason)
        select ${po.code}, site.id, sup.id, ${po.status}, ${po.reason}, ${po.expected_on ?? null},
               ${creator}, ${po.created_at}, ${creator}, ${po.created_at},
               ${submitted ? creator : null}, ${submitted ? po.created_at : null},
               ${po.approved_by ? mockUserId(po.approved_by) : null}, ${po.approved_at ?? null},
               ${po.rejected_by ? mockUserId(po.rejected_by) : null}, ${po.rejected_at ?? null},
               ${po.rejection_reason ?? null}
          from public.sites site, public.suppliers sup
         where site.code = ${po.site} and sup.code = ${po.supplier}
        on conflict (code) do nothing
        returning id`;
      if (!row) continue;
      for (const [n, l] of po.lines.entries()) {
        await tx`
          insert into public.purchase_order_lines (po_id, line_no, item_id, qty, purchase_unit, unit_to_base,
                                                   qty_base, unit_price_thb)
          select ${row.id}, ${n + 1}, i.id, ${l.qty}, ${l.purchase_unit}, public.to_base(i.id, 1, ${l.purchase_unit}),
                 public.to_base(i.id, ${l.qty}, ${l.purchase_unit}), ${l.unit_price_thb}
            from public.items i where i.code = ${l.item}`;
      }
    }
  });
  log(`${suppliers.length} suppliers, ${supplier_prices.length} prices, ${purchase_orders.length} purchase orders`);
};

export default seed;
