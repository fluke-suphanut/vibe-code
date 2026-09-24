import { describe, expect, it } from "vitest";
import { MOCK_NOW, mockUserId } from "../../mock-data";
import { demoCounts, seedDemo } from "../../scripts/seed/demo";
import { scenario } from "../helpers/db";

// `pnpm db:seed:demo` runs inside the scenario's rolled-back transaction (each step a
// savepoint), so the baseline other tests rely on is untouched.
describe("demo seed (pnpm db:seed:demo)", () => {
  it("replays the demo week through the commands, keeps the ledger consistent, and a rerun changes nothing", async () => {
    await scenario(async (s) => {
      const before = await demoCounts(s.admin);
      const first = await seedDemo(s.admin);
      const after = await demoCounts(s.admin);

      for (const [kind, tally] of Object.entries(first)) {
        expect(tally.already, kind).toBe(0);
        expect(tally.done, kind).toBeGreaterThan(0);
      }
      expect(after.lots_off_ledger).toBe(0);
      expect(after.purchase_orders - before.purchase_orders).toBeGreaterThanOrEqual(4);
      expect(after.po_status).toMatchObject({ sent: expect.any(Number), rejected: expect.any(Number) });
      expect(after.transfer_status).toMatchObject({ in_transit: expect.any(Number), received: expect.any(Number) });
      expect(after.discrepancy_status).toMatchObject({
        resolved: expect.any(Number),
        under_investigation: expect.any(Number),
      });
      expect(Object.keys(after.waste_by_type).sort()).toEqual(["damaged", "expired", "prep_loss", "spoiled"]);

      const [dates] = await s.admin(
        (sql) => sql`
        select count(distinct business_date)::int as days,
               bool_and(recorded_at > '2026-09-20T00:00:00Z' and recorded_at <= ${MOCK_NOW}) as in_week
          from waste_records`,
      );
      expect(dates.days).toBeGreaterThanOrEqual(4);
      expect(dates.in_week).toBe(true);

      const second = await seedDemo(s.admin);
      for (const [kind, tally] of Object.entries(second)) {
        expect(tally.done, kind).toBe(0);
      }
      expect(await demoCounts(s.admin)).toEqual(after);
    });
  }, 120000);

  it("leaves the docs/demo.md walkthrough documents and lot picks as the baseline has them", async () => {
    await scenario(async (s) => {
      await seedDemo(s.admin);
      await s.setNow(MOCK_NOW);

      const [po] = await s.admin((sql) => sql`select status from purchase_orders where code = 'PO-2609-002'`);
      expect(po.status).toBe("pending_approval");
      const [sprout] = await s.admin((sql) => sql`select qty_on_hand from lots where code = 'ARI-SPROUT-A'`);
      expect(Number(sprout.qty_on_hand)).toBe(2500);

      const picks = await s.as(
        "U-WH",
        (sql) => sql`
        select item_code, lot_code, is_short
          from transfer_pick_preview((select id from replenishment_requests where code = 'RQ-2609-002'))`,
      );
      const lotsOf = (item: string) => picks.filter((p) => p.item_code === item).map((p) => p.lot_code);
      expect(picks.some((p) => p.is_short)).toBe(false);
      expect(lotsOf("COCONUT-MILK")).toEqual(["CW-COCONUT-B"]);
      expect(lotsOf("JASMINE-RICE")).toEqual(["CW-RICE-A", "CW-RICE-B"]);
      expect(lotsOf("HOLY-BASIL")).toEqual(["CW-BASIL-B"]);
      const [basilA] = await s.admin((sql) => sql`select qty_on_hand from lots where code = 'CW-BASIL-A'`);
      expect(Number(basilA.qty_on_hand)).toBeGreaterThan(0); // still there to be skipped as expired

      const [staff] = await s.admin(
        (sql) => sql`
        select array_agg(s.code order by s.code) as sites
          from user_sites us join sites s on s.id = us.site_id where us.user_id = ${mockUserId("U-STAFF-SIAM")}`,
      );
      expect(staff.sites).toEqual(["BR-SIAM"]);
    });
  }, 120000);
});
