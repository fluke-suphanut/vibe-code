import { describe, expect, it } from "vitest";
import { mock, scenario as mockScenario } from "../../mock-data";
import { scenario, type Scenario } from "../helpers/db";

type WasteInput = {
  lot: string;
  qty: number;
  waste_type: string;
  reason: string;
  idempotency_key?: string;
  unit?: string | null;
  evidence?: string | null;
};

const s06 = mockScenario("S06").steps[0];
const s06Input = s06.input as WasteInput;
const s06Expect = s06.expect as { lot_qty: Record<string, number>; waste_value_thb: number };
// S08's last step: an executive may read every site but cannot record waste.
const s08Exec = mockScenario("S08").steps.find((st) => st.actor === "U-EXEC" && st.command === "record_waste")!;

const opening = (lot: string) => mock.opening.lots.find((l) => l.lot_code === lot)!;

// The lot id is looked up as admin, so a call on another site's lot reaches the command's own
// site check instead of failing the lookup under RLS.
const recordWaste = async (s: Scenario, actor: string, input: WasteInput) => {
  const lotId = await s.idOf("lots", input.lot);
  return s.as(actor, async (sql) => {
    const [{ r }] = await sql`
      select record_waste(
        ${lotId}, ${input.qty}, ${input.waste_type}::waste_type,
        ${input.reason}, ${input.idempotency_key ?? `TEST-${input.lot}-${input.qty}`},
        ${input.unit ?? null}, ${input.evidence ?? null}) as r`;
    return r as Record<string, unknown>;
  });
};

const lotQty = async (s: Scenario, lot: string) =>
  Number((await s.admin((sql) => sql`select qty_on_hand from lots where code = ${lot}`))[0].qty_on_hand);

const counts = async (s: Scenario) => {
  const [row] = await s.admin(
    (sql) => sql`select (select count(*) from stock_movements)::int as movements,
                        (select count(*) from waste_records)::int as records`,
  );
  return row as { movements: number; records: number };
};

describe("10 record_waste", () => {
  it("S06: U-MGR-ARI wastes 2 kg of ARI-SPROUT-A; the lot drops to 500 g and the record is worth ฿60", async () => {
    await scenario(async (s) => {
      const before = await counts(s);
      const r = await recordWaste(s, s06.actor, s06Input);
      expect(r).toMatchObject({ result: "ok", lot_code: s06Input.lot, item_code: "BEAN-SPROUT", waste_type: "expired" });
      expect(Number(r.qty)).toBe(s06Input.qty);
      expect(Number(r.value_thb)).toBe(s06Expect.waste_value_thb);
      for (const [lot, qty] of Object.entries(s06Expect.lot_qty)) {
        expect(await lotQty(s, lot)).toBe(qty);
        expect(Number(r.qty_on_hand)).toBe(qty);
      }
      expect(await counts(s)).toEqual({ movements: before.movements + 1, records: before.records + 1 });

      // The ledger movement: one `waste` out of the chosen lot, sourced from the waste record.
      const [m] = await s.admin(
        (sql) => sql`select m.movement_type, m.qty, m.value_thb, m.source_type, m.source_id, m.note, u.code as actor
                       from stock_movements m join app_users u on u.id = m.actor_id where m.id = ${r.movement_id as number}`,
      );
      expect(m).toMatchObject({ movement_type: "waste", source_type: "waste_record", source_id: r.code, actor: s06.actor });
      expect(Number(m.qty)).toBe(-s06Input.qty);
      expect(Number(m.value_thb)).toBe(-s06Expect.waste_value_thb);
      expect(m.note).toBe(s06Input.reason);

      // It shows in the lot's §6 breakdown and in the waste list the branch manager reads.
      const [bal] = await s.as(s06.actor, (sql) => sql`select qty_wasted, on_hand_qty from lot_balances where lot_code = ${s06Input.lot}`);
      expect(Number(bal.qty_wasted)).toBe(s06Input.qty);
      expect(Number(bal.on_hand_qty)).toBe(s06Expect.lot_qty[s06Input.lot]);
      const rows = await s.as(
        s06.actor,
        (sql) => sql`select code, site_code, lot_code, item_code, waste_type, reason, qty, value_thb, unit_cost_thb, recorded_by_name, business_date::text
                       from waste_record_details`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        code: r.code,
        site_code: "BR-ARI",
        lot_code: s06Input.lot,
        waste_type: "expired",
        reason: s06Input.reason,
        recorded_by_name: mock.master.users.find((u) => u.code === s06.actor)!.name_th,
        business_date: "2026-09-24",
      });
      expect(Number(rows[0].value_thb)).toBe(s06Expect.waste_value_thb);
      expect(Number(rows[0].unit_cost_thb)).toBe(opening(s06Input.lot).unit_cost_thb);
      expect(r.code).toMatch(/^W-2609-\d{3}$/);
    });
  });

  it("S06: replaying W-2609-001 returns the first result and changes nothing", async () => {
    await scenario(async (s) => {
      const first = await recordWaste(s, s06.actor, s06Input);
      const after = await counts(s);
      const again = await recordWaste(s, s06.actor, s06Input);
      expect(again).toEqual({ ...first, result: "duplicate" });
      expect(await counts(s)).toEqual(after);
      expect(await lotQty(s, s06Input.lot)).toBe(s06Expect.lot_qty[s06Input.lot]);

      // Same key, different input: refused, not silently ignored.
      await expect(recordWaste(s, s06.actor, { ...s06Input, qty: 100 })).rejects.toThrow(/idempotency_conflict/);
      expect(await counts(s)).toEqual(after);
    });
  });

  it("S08: U-EXEC cannot record waste (forbidden) and nothing is written", async () => {
    await scenario(async (s) => {
      const input = s08Exec.input as WasteInput;
      const before = await counts(s);
      await expect(recordWaste(s, "U-EXEC", input)).rejects.toThrow((s08Exec.expect as { error: string }).error);
      expect(await counts(s)).toEqual(before);
      expect(await lotQty(s, input.lot)).toBe(opening(input.lot).qty);
    });
  });

  it("10: waste above the lot's balance is rejected with insufficient_stock and writes nothing", async () => {
    await scenario(async (s) => {
      const lot = opening(s06Input.lot);
      const before = await counts(s);
      await expect(
        recordWaste(s, s06.actor, { ...s06Input, qty: lot.qty + 1, idempotency_key: "W-OVER-1" }),
      ).rejects.toThrow(/insufficient_stock/);
      expect(await counts(s)).toEqual(before);
      expect(await lotQty(s, lot.lot_code)).toBe(lot.qty);

      // After S06 only 500 g is left: 501 g is refused, exactly 500 g empties the lot.
      await recordWaste(s, s06.actor, s06Input);
      const left = s06Expect.lot_qty[s06Input.lot];
      await expect(
        recordWaste(s, s06.actor, { ...s06Input, qty: left + 1, idempotency_key: "W-OVER-2" }),
      ).rejects.toThrow(/insufficient_stock/);
      await recordWaste(s, s06.actor, { ...s06Input, qty: left, idempotency_key: "W-REST" });
      expect(await lotQty(s, lot.lot_code)).toBe(0);
      // The key of a refused call was rolled back with it, so it can be retried.
      const [{ n }] = await s.admin((sql) => sql`select count(*)::int as n from command_log where idempotency_key like 'W-OVER-%'`);
      expect(n).toBe(0);
    });
  });

  it("10: reserved stock cannot be wasted", async () => {
    await scenario(async (s) => {
      const lot = opening("ARI-PORK-A");
      await s.admin((sql) => sql`update lots set qty_reserved = 2000 where code = ${lot.lot_code}`);
      await expect(
        recordWaste(s, "U-MGR-ARI", { lot: lot.lot_code, qty: lot.qty - 1999, waste_type: "damaged", reason: "หล่น" }),
      ).rejects.toThrow(/insufficient_stock/);
      await recordWaste(s, "U-MGR-ARI", { lot: lot.lot_code, qty: lot.qty - 2000, waste_type: "damaged", reason: "หล่น" });
      expect(await lotQty(s, lot.lot_code)).toBe(2000);
    });
  });

  it("S08: waste only on lots of the user's own sites, by roles that record waste", async () => {
    await scenario(async (s) => {
      const before = await counts(s);
      const ariPork = { lot: "ARI-PORK-A", qty: 100, waste_type: "damaged", reason: "ทดสอบ" };
      // Another branch's manager and staff.
      await expect(recordWaste(s, "U-MGR-SIAM", ariPork)).rejects.toThrow(/forbidden/);
      await expect(recordWaste(s, "U-STAFF-SIAM", ariPork)).rejects.toThrow(/forbidden/);
      // Purchasing and approval roles do not record waste.
      await expect(recordWaste(s, "U-PURCH", { ...ariPork, lot: "CW-PORK-A" })).rejects.toThrow(/forbidden/);
      await expect(recordWaste(s, "U-APPROVER", ariPork)).rejects.toThrow(/forbidden/);
      // The warehouse cannot write off branch stock.
      await expect(recordWaste(s, "U-WH", ariPork)).rejects.toThrow(/forbidden/);
      expect(await counts(s)).toEqual(before);
      // Anonymous callers cannot even execute the function.
      await expect(recordWaste(s, null as unknown as string, ariPork)).rejects.toThrow(/permission denied/);

      // Allowed: branch staff at their branch, warehouse staff at CW, admin anywhere.
      await recordWaste(s, "U-STAFF-SIAM", { lot: "SIAM-PORK-A", qty: 50, waste_type: "prep_loss", reason: "ตัดแต่ง" });
      await recordWaste(s, "U-WH", { lot: "CW-PORK-A", qty: 500, waste_type: "spoiled", reason: "ตู้เย็นดับ" });
      await recordWaste(s, "U-ADMIN", ariPork);
      expect((await counts(s)).records).toBe(before.records + 3);
    });
  });

  it("10: quantity in a purchase unit converts to base units; reason, type and quantity are validated", async () => {
    await scenario(async (s) => {
      const r = await recordWaste(s, s06.actor, { ...s06Input, qty: 2, unit: "kg", idempotency_key: "W-KG" });
      expect(Number(r.qty)).toBe(s06Input.qty);
      expect(Number(r.value_thb)).toBe(s06Expect.waste_value_thb);
      const [row] = await s.admin((sql) => sql`select entered_qty, entered_unit, evidence from waste_records where code = ${r.code as string}`);
      expect({ qty: Number(row.entered_qty), unit: row.entered_unit, evidence: row.evidence }).toEqual({ qty: 2, unit: "kg", evidence: null });

      const base = { lot: "ARI-EGG-A", qty: 1, waste_type: "damaged", reason: "ไข่แตก" };
      const egg = await recordWaste(s, "U-MGR-ARI", { ...base, unit: "แผง", evidence: "https://example.test/egg.jpg" });
      expect(Number(egg.qty)).toBe(30);
      const [e] = await s.admin((sql) => sql`select evidence from waste_records where code = ${egg.code as string}`);
      expect(e.evidence).toBe("https://example.test/egg.jpg");

      await expect(recordWaste(s, "U-MGR-ARI", { ...base, unit: "kg", idempotency_key: "W-BADUNIT" })).rejects.toThrow(/unknown_unit/);
      await expect(recordWaste(s, "U-MGR-ARI", { ...base, reason: "  ", idempotency_key: "W-NOREASON" })).rejects.toThrow(/reason_required/);
      await expect(recordWaste(s, "U-MGR-ARI", { ...base, qty: 0, idempotency_key: "W-ZERO" })).rejects.toThrow(/invalid_input/);
      await expect(recordWaste(s, "U-MGR-ARI", { ...base, qty: -5, idempotency_key: "W-NEG" })).rejects.toThrow(/invalid_input/);
      await expect(recordWaste(s, "U-MGR-ARI", { ...base, waste_type: "stolen", idempotency_key: "W-TYPE" })).rejects.toThrow(/invalid input value for enum/);
      await expect(recordWaste(s, "U-MGR-ARI", { ...base, idempotency_key: " " })).rejects.toThrow(/idempotency_key_required/);
      await expect(
        s.as("U-MGR-ARI", (sql) => sql`select record_waste(gen_random_uuid(), 1, 'damaged', 'x', 'W-NOLOT')`),
      ).rejects.toThrow(/not_found/);
    });
  });

  it("10: waste records are site-scoped under RLS and read-only to app roles", async () => {
    await scenario(async (s) => {
      await recordWaste(s, s06.actor, s06Input);
      await recordWaste(s, "U-STAFF-SIAM", { lot: "SIAM-PORK-A", qty: 50, waste_type: "prep_loss", reason: "ตัดแต่ง" });
      const sites = (actor: string) =>
        s.as(actor, async (sql) => (await sql`select site_code from waste_record_details order by site_code`).map((r) => r.site_code));
      expect(await sites("U-MGR-ARI")).toEqual(["BR-ARI"]);
      expect(await sites("U-MGR-SIAM")).toEqual(["BR-SIAM"]);
      expect(await sites("U-EXEC")).toEqual(["BR-ARI", "BR-SIAM"]);
      expect(await sites("U-WH")).toEqual([]);
      expect(await s.as(null, async (sql) => sql`select 1 from waste_records`).catch((e: Error) => e.message)).toMatch(/permission denied/);
      await expect(
        s.as("U-MGR-ARI", (sql) => sql`update waste_records set qty = 1`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`delete from waste_records`),
      ).rejects.toThrow(/permission denied/);
    });
  });
});

describe("10 app.record_waste_lines (internal, used by ticket 13)", () => {
  const siamPork = () => [
    { lot_id: "SIAM-PORK-A", qty: 150 },
  ];
  const lines = (s: Scenario, ls: { lot_id: string; qty: number }[]) =>
    s.admin(async (sql) => {
      const out = [];
      for (const l of ls) out.push({ lot_id: (await sql`select id from lots where code = ${l.lot_id}`)[0].id, qty: l.qty });
      return out;
    });

  it("S14 shape: writes customer_return waste against known lots as a system actor, valued at lot cost", async () => {
    await scenario(async (s) => {
      const payload = await lines(s, [...siamPork(), { lot_id: "SIAM-PORK-B", qty: 10 }]);
      const rows = await s.admin(
        (sql) => sql`select code, waste_type, qty, value_thb, source_type, source_id, system_actor, recorded_by, business_date::text, movement_id
                       from app.record_waste_lines(${sql.json(payload)}, 'customer_return', 'คืนอาหารที่ทำแล้ว', 'pos_line', 'E-1009/L1',
                                                   '2026-09-23', 'pos:POS-DEMO')`,
      );
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        waste_type: "customer_return",
        source_type: "pos_line",
        source_id: "E-1009/L1",
        system_actor: "pos:POS-DEMO",
        recorded_by: null,
        business_date: "2026-09-23",
      });
      // 150 g of SIAM-PORK-A at its lot cost (the S14 oracle's value for that lot).
      expect(Number(rows[0].value_thb)).toBe(150 * opening("SIAM-PORK-A").unit_cost_thb);
      expect(await lotQty(s, "SIAM-PORK-A")).toBe(opening("SIAM-PORK-A").qty - 150);
      expect(await lotQty(s, "SIAM-PORK-B")).toBe(opening("SIAM-PORK-B").qty - 10);
      const [m] = await s.admin((sql) => sql`select movement_type, system_actor, actor_id from stock_movements where id = ${rows[0].movement_id}`);
      expect(m).toEqual({ movement_type: "waste", system_actor: "pos:POS-DEMO", actor_id: null });
    });
  });

  it("10: all lines or none; and app roles cannot call it", async () => {
    await scenario(async (s) => {
      const before = await counts(s);
      const payload = await lines(s, [...siamPork(), { lot_id: "SIAM-PORK-B", qty: 1_000_000 }]);
      await expect(
        s.admin((sql) => sql`select * from app.record_waste_lines(${sql.json(payload)}, 'customer_return', 'x', 'pos_line', 'E-X/L1', null, 'pos:POS-DEMO')`),
      ).rejects.toThrow(/insufficient_stock/);
      await expect(
        s.admin((sql) => sql`select * from app.record_waste_lines('[]'::jsonb, 'customer_return', 'x', 'pos_line', 'E-X/L1', null, 'pos:POS-DEMO')`),
      ).rejects.toThrow(/invalid_input/);
      expect(await counts(s)).toEqual(before);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select * from app.record_waste_lines(${sql.json(payload.slice(0, 1))}, 'other', 'x', 'manual', null)`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select app.write_waste(${payload[0].lot_id}, 1, 'other', 'x')`),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
