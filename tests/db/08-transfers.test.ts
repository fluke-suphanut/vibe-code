import { describe, expect, it } from "vitest";
import { mock, scenario as mockScenario } from "../../mock-data";
import { scenario, type Scenario } from "../helpers/db";

type Sql = Parameters<Parameters<Scenario["as"]>[1]>[0];
type Pick = { lot: string; qty: number };

const S03 = mockScenario("S03");
const shipStep = S03.steps[0];
const receiveStep = S03.steps[1];
const shipExpect = shipStep.expect as {
  lot_picks: Record<string, (Pick & { why?: string })[]>;
  available: Record<string, Record<string, number>>;
  in_transit: Record<string, number>;
};
const receiveInput = receiveStep.input as {
  transfer: string;
  idempotency_key: string;
  lines: { item: string; qty_received: number; note?: string }[];
};
const receiveExpect = receiveStep.expect as {
  available: Record<string, Record<string, number>>;
  in_transit: Record<string, number>;
  discrepancy: Record<string, number | string>;
};
const mockRq = (code: string) => mock.documents.replenishment_requests.find((r) => r.code === code)!;
const lotOf = (code: string) => mock.opening.lots.find((l) => l.lot_code === code)!;

const requestId = (s: Scenario, code: string) => s.idOf("replenishment_requests", code);

const available = async (s: Scenario, site: string, item: string, user?: string) => {
  const q = (sql: Sql) =>
    sql`select available_qty, on_hand_qty from stock_balances where site_code = ${site} and item_code = ${item}`;
  const [row] = user ? await s.as(user, q) : await s.admin(q);
  return Number(row?.available_qty ?? 0);
};

const inTransit = async (s: Scenario, item: string, user?: string) => {
  const q = (sql: Sql) =>
    sql`select coalesce(sum(qty), 0) as qty from in_transit_balances where item_code = ${item}`;
  const [row] = user ? await s.as(user, q) : await s.admin(q);
  return Number(row.qty);
};

const movementCount = async (s: Scenario) =>
  Number((await s.admin((sql) => sql`select count(*) as n from stock_movements`))[0].n);
const lotCount = async (s: Scenario) => Number((await s.admin((sql) => sql`select count(*) as n from lots`))[0].n);
const lotQty = async (s: Scenario, lot: string) =>
  Number((await s.admin((sql) => sql`select qty_on_hand from lots where code = ${lot}`))[0].qty_on_hand);

const ship = (s: Scenario, user: string, request: string, key: string) =>
  s.as(user, async (sql: Sql) => {
    const [row] = await sql`select public.ship_transfer(${request}::uuid, ${key}) as r`;
    return row.r as {
      result: string;
      transfer_id: string;
      transfer_code: string;
      status: string;
      lines: { item: string; qty: number; picks: { lot: string; qty: number }[] }[];
    };
  });

type ReceiveLine = { item: string; qty_received: number | string; note?: string; location?: string };
async function receiveLines(s: Scenario, lines: ReceiveLine[]) {
  const out: { item_id: string; qty_received: number | string; note?: string; location_id?: string }[] = [];
  for (const l of lines) {
    out.push({
      item_id: await s.idOf("items", l.item),
      qty_received: l.qty_received,
      ...(l.note ? { note: l.note } : {}),
      ...(l.location ? { location_id: await s.idOf("locations", l.location) } : {}),
    });
  }
  return out;
}

const receive = async (s: Scenario, user: string, transfer: string, lines: ReceiveLine[], key: string) => {
  const payload = await receiveLines(s, lines);
  return s.as(user, async (sql: Sql) => {
    const [row] = await sql`select public.receive_transfer(${transfer}::uuid, ${sql.json(payload)}::jsonb, ${key}) as r`;
    return row.r as {
      result: string;
      transfer_code: string;
      lines: { item: string; qty_received: number; lots: { lot: string; from_lot: string; qty: number }[] }[];
      discrepancies: { item: string; qty_diff: number; value_thb: number; status: string }[];
    };
  });
};

const submit = async (
  s: Scenario,
  user: string,
  site: string,
  lines: { item: string; qty: number | string; unit?: string }[],
  key: string,
  note: string | null = null,
) => {
  const siteId = await s.idOf("sites", site);
  const payload: { item_id: string; qty: number | string; unit: string | null }[] = [];
  for (const l of lines) payload.push({ item_id: await s.idOf("items", l.item), qty: l.qty, unit: l.unit ?? null });
  return s.as(user, async (sql: Sql) => {
    const [row] = await sql`
      select public.submit_replenishment_request(${siteId}::uuid, ${sql.json(payload)}::jsonb, ${note}::text,
                                                 null::date, ${key}) as r`;
    return row.r as { result: string; request_id: string; code: string; status: string };
  });
};

const approve = async (
  s: Scenario,
  user: string,
  request: string,
  lines: { item: string; qty_approved: number }[] | null = null,
  note: string | null = null,
) => {
  const payload = lines
    ? await Promise.all(lines.map(async (l) => ({ item_id: await s.idOf("items", l.item), qty_approved: l.qty_approved })))
    : null;
  return s.as(user, async (sql: Sql) => {
    const [row] = await sql`
      select public.approve_replenishment_request(${request}::uuid,
        ${payload ? sql.json(payload) : null}::jsonb, ${note}::text) as status`;
    return row.status as string;
  });
};

/** Picks of a transfer per item, in pick order. */
const picksOf = async (s: Scenario, transferId: string) => {
  const rows = await s.admin(
    (sql) => sql<{ item: string; lot: string; qty: string }[]>`
      select i.code as item, p.source_lot_code as lot, p.qty
        from transfer_lot_picks p join transfer_lines l on l.id = p.transfer_line_id join items i on i.id = l.item_id
       where p.transfer_id = ${transferId}
       order by l.line_no, p.pick_no`,
  );
  const out: Record<string, Pick[]> = {};
  for (const r of rows) (out[r.item] ??= []).push({ lot: r.lot, qty: Number(r.qty) });
  return out;
};

const expectedPicks = Object.fromEntries(
  Object.entries(shipExpect.lot_picks).map(([item, picks]) => [item, picks.map(({ lot, qty }) => ({ lot, qty }))]),
);

/** Runs S03 step 1 and returns the transfer. */
async function shipS03(s: Scenario) {
  const rq = await requestId(s, shipStep.input!.request as string);
  const shipped = await ship(s, shipStep.actor, rq, shipStep.input!.idempotency_key as string);
  return { rq, shipped };
}

describe("08 replenishment requests, transfers and discrepancies", () => {
  it("08: seed loads RQ-2609-001 (submitted) and RQ-2609-002 (approved) from mock-data", async () => {
    await scenario(async (s) => {
      for (const m of mock.documents.replenishment_requests) {
        const [row] = await s.admin(
          (sql) => sql`
            select r.status, site.code as site, cw.code as from_site, u.code as requested_by, r.requested_at,
                   a.code as approved_by, r.approved_at,
                   (select jsonb_agg(jsonb_build_object('item', i.code, 'qty', l.qty_requested, 'approved', l.qty_approved)
                                     order by l.line_no)
                      from replenishment_request_lines l join items i on i.id = l.item_id where l.request_id = r.id) as lines
              from replenishment_requests r
              join sites site on site.id = r.site_id join sites cw on cw.id = r.from_site_id
              join app_users u on u.id = r.requested_by left join app_users a on a.id = r.approved_by
             where r.code = ${m.code}`,
        );
        expect(row, m.code).toMatchObject({
          status: m.status,
          site: m.site,
          from_site: "CW",
          requested_by: m.requested_by,
          approved_by: m.approved_by ?? null,
        });
        expect((row.requested_at as Date).toISOString()).toBe(new Date(m.requested_at).toISOString());
        expect(
          (row.lines as { item: string; qty: number; approved: number | null }[]).map((l) => ({
            item: l.item,
            qty: Number(l.qty),
            approved: l.approved === null ? null : Number(l.approved),
          })),
        ).toEqual(m.lines.map((l) => ({ item: l.item, qty: l.qty, approved: m.status === "approved" ? l.qty : null })));
      }
    });
  });

  it("S03: ship picks lots by FEFO/FIFO skipping expired CW-BASIL-A, in transit is in neither balance; receive 9 of 10 kg leaves a 1 kg discrepancy — every step", async () => {
    await scenario(async (s) => {
      const transfersBefore = Number((await s.admin((sql) => sql`select count(*) as n from transfers`))[0].n);
      const movementsBefore = await movementCount(s);

      // Step 1: U-WH ships RQ-2609-002.
      const { rq, shipped } = await shipS03(s);
      expect(shipped.result).toBe("ok");
      expect(shipped.status).toBe("in_transit");
      expect(shipped.transfer_code).toMatch(/^TR-2609-\d{3}$/);
      // The scenario calls the first transfer of the month TR-2609-001.
      if (transfersBefore === 0) expect(shipped.transfer_code).toBe(receiveInput.transfer);

      expect(await picksOf(s, shipped.transfer_id)).toEqual(expectedPicks);
      expect(
        Object.fromEntries(shipped.lines.map((l) => [l.item, l.picks.map((p) => ({ lot: p.lot, qty: Number(p.qty) }))])),
      ).toEqual(expectedPicks);
      // Expired CW-BASIL-A is never picked and keeps its stock.
      expect(await lotQty(s, "CW-BASIL-A")).toBe(lotOf("CW-BASIL-A").qty);

      // One transfer_out movement per picked lot, from the lot, at the frozen clock, by U-WH.
      const outs = await s.admin(
        (sql) => sql<{ lot: string; qty: string; source_type: string; source_id: string; actor: string }[]>`
          select l.code as lot, m.qty, m.source_type, m.source_id, u.code as actor
            from stock_movements m join lots l on l.id = m.lot_id join app_users u on u.id = m.actor_id
           where m.movement_type = 'transfer_out' order by m.id`,
      );
      const flat = Object.values(expectedPicks).flat();
      expect(outs.map((m) => ({ lot: m.lot, qty: -Number(m.qty) }))).toEqual(flat);
      for (const m of outs) expect(m).toMatchObject({ source_type: "transfer", source_id: shipped.transfer_code, actor: "U-WH" });

      // Balances: in transit is in neither site's available stock.
      for (const [site, items] of Object.entries(shipExpect.available)) {
        for (const [item, qty] of Object.entries(items)) expect(await available(s, site, item), `${site} ${item}`).toBe(qty);
      }
      expect(await available(s, "BR-SIAM", "PORK-MINCED", "U-MGR-SIAM")).toBe(shipExpect.available["BR-SIAM"]["PORK-MINCED"]);
      for (const [item, qty] of Object.entries(shipExpect.in_transit)) {
        expect(await inTransit(s, item)).toBe(qty);
        expect(await inTransit(s, item, "U-MGR-SIAM")).toBe(qty);
        expect(await inTransit(s, item, "U-WH")).toBe(qty);
      }
      const status = await s.admin((sql) => sql`select status from replenishment_requests where id = ${rq}`);
      expect(status[0].status).toBe("shipped");

      // Replaying the ship key returns the first result and moves nothing.
      const afterShip = await movementCount(s);
      expect(afterShip - movementsBefore).toBe(flat.length);
      const replay = await ship(s, shipStep.actor, rq, shipStep.input!.idempotency_key as string);
      expect(replay.result).toBe("duplicate");
      expect(replay.transfer_code).toBe(shipped.transfer_code);
      expect(await movementCount(s)).toBe(afterShip);
      expect(Number((await s.admin((sql) => sql`select count(*) as n from transfers`))[0].n)).toBe(transfersBefore + 1);

      // Step 2: U-MGR-SIAM receives 9 kg of the 10 kg pork, everything else in full.
      const lotsBefore = await lotCount(s);
      const received = await receive(s, receiveStep.actor, shipped.transfer_id, receiveInput.lines, receiveInput.idempotency_key);
      expect(received.result).toBe("ok");
      for (const [site, items] of Object.entries(receiveExpect.available)) {
        for (const [item, qty] of Object.entries(items)) {
          expect(await available(s, site, item), `${site} ${item}`).toBe(qty);
          expect(await available(s, site, item, "U-MGR-SIAM"), `${site} ${item} under RLS`).toBe(qty);
        }
      }
      for (const [item, qty] of Object.entries(receiveExpect.in_transit)) expect(await inTransit(s, item)).toBe(qty);

      const { status: discStatus, ...discQty } = receiveExpect.discrepancy;
      const disc = await s.as(
        "U-MGR-SIAM",
        (sql) => sql`
          select i.code as item, d.qty_diff, d.qty_shipped, d.qty_received, d.status, d.note, d.value_thb, u.code as reported_by
            from transfer_discrepancies d join items i on i.id = d.item_id
            left join lateral (select code from app_users where id = d.reported_by) u on true
           where d.transfer_id = ${shipped.transfer_id}`,
      );
      expect(disc).toHaveLength(Object.keys(discQty).length);
      for (const [item, qty] of Object.entries(discQty)) {
        const d = disc.find((r) => r.item === item)!;
        expect(Number(d.qty_diff)).toBe(qty);
        expect(d.status).toBe(discStatus);
        expect(d.note).toBe(receiveInput.lines.find((l) => l.item === item)!.note);
        // The missing kilo was picked from CW-PORK-A, so it is valued at that lot's cost.
        expect(Number(d.value_thb)).toBeCloseTo(Number(qty) * lotOf("CW-PORK-A").unit_cost_thb, 4);
      }
      expect(received.discrepancies.map((d) => ({ item: d.item, qty: Number(d.qty_diff), status: d.status }))).toEqual(
        Object.entries(discQty).map(([item, qty]) => ({ item, qty, status: discStatus })),
      );

      // Each shipped lot became one branch lot with the source lot's expiry and cost.
      const branchLots = await s.admin(
        (sql) => sql<{ code: string; site: string; location: string; qty_on_hand: string; expires_on: string; unit_cost_thb: string; received_at: Date; source_id: string }[]>`
          select l.code, s.code as site, loc.code as location, l.qty_on_hand, l.expires_on::text, l.unit_cost_thb,
                 l.received_at, l.source_id
            from lots l join sites s on s.id = l.site_id join locations loc on loc.id = l.location_id
           where l.source_type = 'transfer' order by l.code`,
      );
      expect(branchLots).toHaveLength(flat.length);
      expect(await lotCount(s)).toBe(lotsBefore + flat.length);
      for (const p of flat) {
        const lot = branchLots.find((l) => l.code === `${shipped.transfer_code}-${p.lot}`)!;
        const src = lotOf(p.lot);
        expect(lot, p.lot).toBeDefined();
        expect(lot.site).toBe("BR-SIAM");
        expect(lot.expires_on).toBe(src.expires_on);
        expect(Number(lot.unit_cost_thb)).toBe(src.unit_cost_thb);
        expect(lot.received_at.toISOString()).toBe(new Date(src.received_at).toISOString());
        expect(lot.source_id).toBe(shipped.transfer_code);
        const got = receiveInput.lines.find((l) => l.item === src.item)!.qty_received;
        expect(Number(lot.qty_on_hand)).toBe(src.item === "PORK-MINCED" ? got : p.qty);
      }
      // Branch stock goes where the item already lives at the branch (pork in the fridge, rice on the dry shelf).
      expect(branchLots.find((l) => l.code.endsWith("CW-PORK-A"))!.location).toBe("SIAM-FRIDGE");
      expect(branchLots.find((l) => l.code.endsWith("CW-RICE-A"))!.location).toBe("SIAM-DRY");

      const states = await s.admin(
        (sql) => sql`
          select t.status, r.status as request_status, u.code as received_by
            from transfers t join replenishment_requests r on r.id = t.request_id join app_users u on u.id = t.received_by
           where t.id = ${shipped.transfer_id}`,
      );
      expect(states[0]).toMatchObject({ status: "received", request_status: "received", received_by: "U-MGR-SIAM" });

      // Replaying the receive key changes nothing.
      const afterReceive = await movementCount(s);
      const again = await receive(s, receiveStep.actor, shipped.transfer_id, receiveInput.lines, receiveInput.idempotency_key);
      expect(again.result).toBe("duplicate");
      expect(await movementCount(s)).toBe(afterReceive);
      expect(await available(s, "BR-SIAM", "PORK-MINCED")).toBe(receiveExpect.available["BR-SIAM"]["PORK-MINCED"]);
      // A new key cannot receive the transfer twice.
      await expect(
        receive(s, receiveStep.actor, shipped.transfer_id, receiveInput.lines, "TR-SECOND-RECEIPT"),
      ).rejects.toThrow("transfer_not_in_transit");
    });
  });

  it("08: branches see only their own requests and transfers; the warehouse and executives see all", async () => {
    await scenario(async (s) => {
      const { shipped } = await shipS03(s);
      await receive(s, receiveStep.actor, shipped.transfer_id, receiveInput.lines, receiveInput.idempotency_key);
      const visible = async (user: string) => {
        const rq = await s.as(user, (sql) => sql`select code from replenishment_requests order by code`);
        const lines = await s.as(user, (sql) => sql`select count(*)::int as n from replenishment_request_lines`);
        const tr = await s.as(user, (sql) => sql`select code from transfers`);
        const picks = await s.as(user, (sql) => sql`select count(*)::int as n from transfer_lot_picks`);
        const disc = await s.as(user, (sql) => sql`select count(*)::int as n from transfer_discrepancies`);
        return {
          requests: rq.map((r) => r.code),
          lines: lines[0].n,
          transfers: tr.map((r) => r.code),
          picks: picks[0].n,
          discrepancies: disc[0].n,
        };
      };
      const n = (code: string) => mockRq(code).lines.length;
      const picks = Object.values(expectedPicks).flat().length;
      const all = {
        requests: ["RQ-2609-001", "RQ-2609-002"],
        lines: n("RQ-2609-001") + n("RQ-2609-002"),
        transfers: [shipped.transfer_code],
        picks,
        discrepancies: 1,
      };
      expect(await visible("U-WH")).toEqual(all);
      expect(await visible("U-EXEC")).toEqual(all);
      expect(await visible("U-MGR-SIAM")).toEqual({
        requests: ["RQ-2609-002"],
        lines: n("RQ-2609-002"),
        transfers: [shipped.transfer_code],
        picks,
        discrepancies: 1,
      });
      expect((await visible("U-STAFF-SIAM")).transfers).toEqual([shipped.transfer_code]);
      expect(await visible("U-MGR-ARI")).toEqual({
        requests: ["RQ-2609-001"],
        lines: n("RQ-2609-001"),
        transfers: [],
        picks: 0,
        discrepancies: 0,
      });
      expect(await visible("U-MGR-THONGLOR")).toEqual({ requests: [], lines: 0, transfers: [], picks: 0, discrepancies: 0 });
      expect(await s.as("U-MGR-ARI", (sql) => sql`select * from transfers_in_transit`)).toEqual([]);

      // Nobody writes the tables directly.
      await expect(
        s.as("U-WH", (sql) => sql`update replenishment_requests set status = 'approved' where code = 'RQ-2609-001'`),
      ).rejects.toThrow(/permission denied/);
      await expect(s.as("U-MGR-SIAM", (sql) => sql`delete from transfer_discrepancies`)).rejects.toThrow(/permission denied/);

      // Names for the screens follow the same visibility.
      const names = await s.as("U-MGR-ARI", (sql) => sql`select name_th from transfer_actor_names()`);
      expect(names.map((r) => r.name_th)).toEqual([mock.master.users.find((u) => u.code === "U-MGR-ARI")!.name_th]);
      const sites = await s.as("U-WH", (sql) => sql`select code from transfer_site_names() order by code`);
      expect(sites.map((r) => r.code)).toEqual(["BR-ARI", "BR-SIAM", "CW"]);
      const siamSites = await s.as("U-MGR-SIAM", (sql) => sql`select code from transfer_site_names() order by code`);
      expect(siamSites.map((r) => r.code)).toEqual(["BR-SIAM", "CW"]);
    });
  });

  it("08: a branch manager submits a request in any unit of the item; the key makes a double submit one request", async () => {
    await scenario(async (s) => {
      const lines = [
        { item: "PORK-MINCED", qty: 2, unit: "kg" },
        { item: "COCONUT-MILK", qty: 1, unit: "ลัง 12 กล่อง" },
        { item: "HOLY-BASIL", qty: 300 },
      ];
      const first = await submit(s, "U-MGR-THONGLOR", "BR-THONGLOR", lines, "RQ-FORM-1", "เตรียมโปรโมชัน");
      expect(first).toMatchObject({ result: "ok", status: "submitted" });
      expect(first.code).toMatch(/^RQ-2609-\d{3}$/);
      const again = await submit(s, "U-MGR-THONGLOR", "BR-THONGLOR", lines, "RQ-FORM-1", "เตรียมโปรโมชัน");
      expect(again).toMatchObject({ result: "duplicate", code: first.code });
      const rows = await s.admin(
        (sql) => sql`
          select r.code, r.status, s.code as site, cw.code as from_site, u.code as requested_by, r.note,
                 (select jsonb_agg(jsonb_build_object('item', i.code, 'qty', l.qty_requested) order by l.line_no)
                    from replenishment_request_lines l join items i on i.id = l.item_id where l.request_id = r.id) as lines
            from replenishment_requests r join sites s on s.id = r.site_id join sites cw on cw.id = r.from_site_id
            join app_users u on u.id = r.requested_by
           where s.code = 'BR-THONGLOR'`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ code: first.code, status: "submitted", from_site: "CW", requested_by: "U-MGR-THONGLOR" });
      expect((rows[0].lines as { item: string; qty: number }[]).map((l) => [l.item, Number(l.qty)])).toEqual([
        ["PORK-MINCED", 2000],
        ["COCONUT-MILK", 12000],
        ["HOLY-BASIL", 300],
      ]);
      const audit = await s.admin(
        (sql) => sql`select a.action, u.code as actor, s.code as site from audit_log a join app_users u on u.id = a.actor_id
                      join sites s on s.id = a.site_id where a.entity = 'replenishment_request' and a.entity_id = ${first.code}`,
      );
      expect(audit).toEqual([{ action: "submit", actor: "U-MGR-THONGLOR", site: "BR-THONGLOR" }]);

      // Only a branch manager, only for their own branch, only with valid lines.
      await expect(submit(s, "U-MGR-THONGLOR", "BR-SIAM", lines, "RQ-X1")).rejects.toThrow("forbidden");
      await expect(submit(s, "U-STAFF-SIAM", "BR-SIAM", lines, "RQ-X2")).rejects.toThrow("forbidden");
      await expect(submit(s, "U-WH", "CW", lines, "RQ-X3")).rejects.toThrow("forbidden");
      await expect(submit(s, "U-MGR-SIAM", "BR-SIAM", [], "RQ-X4")).rejects.toThrow("request_empty");
      await expect(
        submit(s, "U-MGR-SIAM", "BR-SIAM", [{ item: "PORK-MINCED", qty: 1 }, { item: "PORK-MINCED", qty: 2 }], "RQ-X5"),
      ).rejects.toThrow("duplicate_item");
      await expect(submit(s, "U-MGR-SIAM", "BR-SIAM", [{ item: "PORK-MINCED", qty: 1, unit: "ลัง" }], "RQ-X6")).rejects.toThrow(
        "unknown_unit",
      );
      await expect(submit(s, "U-MGR-SIAM", "BR-SIAM", [{ item: "PORK-MINCED", qty: 0 }], "RQ-X7")).rejects.toThrow(
        "invalid_input",
      );
      await expect(submit(s, "U-MGR-SIAM", "BR-SIAM", [{ item: "PORK-MINCED", qty: "NaN" }], "RQ-X8")).rejects.toThrow(
        "invalid_input",
      );
      await expect(submit(s, "U-MGR-SIAM", "BR-SIAM", lines, "")).rejects.toThrow("idempotency_key_required");
    });
  });

  it("08: the warehouse approves (changed quantities need a note) or rejects with a reason; others cannot", async () => {
    await scenario(async (s) => {
      const rq1 = await requestId(s, "RQ-2609-001");
      await expect(approve(s, "U-MGR-ARI", rq1)).rejects.toThrow("forbidden");
      await expect(approve(s, "U-APPROVER", rq1)).rejects.toThrow("forbidden");
      await expect(approve(s, "U-WH", rq1, [{ item: "PORK-MINCED", qty_approved: 2000 }])).rejects.toThrow("reason_required");
      await expect(approve(s, "U-WH", rq1, [{ item: "JASMINE-RICE", qty_approved: 1 }], "x")).rejects.toThrow("invalid_input");
      await expect(
        approve(
          s,
          "U-WH",
          rq1,
          mockRq("RQ-2609-001").lines.map((l) => ({ item: l.item, qty_approved: 0 })),
          "ไม่มีของ",
        ),
      ).rejects.toThrow("request_empty");

      expect(
        await approve(s, "U-WH", rq1, [{ item: "BEAN-SPROUT", qty_approved: 0 }], "ถั่วงอกที่คลังหมดอายุ ส่งรอบหน้า"),
      ).toBe("approved");
      const lines = await s.admin(
        (sql) => sql`select i.code, l.qty_requested, l.qty_approved from replenishment_request_lines l join items i on i.id = l.item_id
                      where l.request_id = ${rq1} order by l.line_no`,
      );
      expect(lines.map((l) => [l.code, Number(l.qty_approved)])).toEqual(
        mockRq("RQ-2609-001").lines.map((l) => [l.item, l.item === "BEAN-SPROUT" ? 0 : l.qty]),
      );
      const [rq] = await s.admin(
        (sql) => sql`select r.status, u.code as approved_by, r.approval_note from replenishment_requests r
                      join app_users u on u.id = r.approved_by where r.id = ${rq1}`,
      );
      expect(rq).toMatchObject({ status: "approved", approved_by: "U-WH", approval_note: "ถั่วงอกที่คลังหมดอายุ ส่งรอบหน้า" });
      await expect(approve(s, "U-WH", rq1)).rejects.toThrow("request_not_pending");

      // Reject: reason required; an approved request can still be turned down before it ships.
      const reject = (user: string, id: string, reason: string) =>
        s.as(user, (sql) => sql`select public.reject_replenishment_request(${id}::uuid, ${reason}) as status`);
      await expect(reject("U-WH", rq1, " ")).rejects.toThrow("reason_required");
      await expect(reject("U-MGR-ARI", rq1, "ไม่เอาแล้ว")).rejects.toThrow("forbidden");
      expect((await reject("U-WH", rq1, "รถส่งของเสีย"))[0].status).toBe("rejected");
      await expect(reject("U-WH", rq1, "ซ้ำ")).rejects.toThrow("request_closed");
      await expect(ship(s, "U-WH", rq1, "SHIP-REJECTED")).rejects.toThrow("request_not_approved");

      const audit = await s.admin(
        (sql) => sql`select a.action, u.code as actor, a.reason, a.before->>'status' as before, a.after->>'status' as after
                       from audit_log a join app_users u on u.id = a.actor_id
                      where a.entity = 'replenishment_request' and a.entity_id = 'RQ-2609-001' order by a.id`,
      );
      expect(audit).toEqual([
        { action: "approve", actor: "U-WH", reason: "ถั่วงอกที่คลังหมดอายุ ส่งรอบหน้า", before: "submitted", after: "approved" },
        { action: "reject", actor: "U-WH", reason: "รถส่งของเสีย", before: "approved", after: "rejected" },
      ]);
    });
  });

  it("08: the pick list previews the same lots ship_transfer takes, and shows a shortage instead of lots", async () => {
    await scenario(async (s) => {
      const preview = (user: string, id: string) =>
        s.as(
          user,
          (sql) => sql<{ item_code: string; lot_code: string | null; qty: string | null; is_short: boolean; usable_qty: string; location_code: string | null }[]>`
            select * from public.transfer_pick_preview(${id}::uuid)`,
        );
      const rq2 = await requestId(s, "RQ-2609-002");
      const rows = await preview("U-WH", rq2);
      const grouped: Record<string, Pick[]> = {};
      for (const r of rows) (grouped[r.item_code] ??= []).push({ lot: r.lot_code!, qty: Number(r.qty) });
      expect(grouped).toEqual(expectedPicks);
      expect(rows.every((r) => !r.is_short)).toBe(true);
      expect(rows.find((r) => r.lot_code === "CW-RICE-A")!.location_code).toBe("CW-DRY");
      await expect(preview("U-MGR-SIAM", rq2)).rejects.toThrow("forbidden");

      // RQ-2609-001: the warehouse's only bean sprout lot has expired, so that line is short.
      const rq1 = await requestId(s, "RQ-2609-001");
      const rows1 = await preview("U-WH", rq1);
      const sprout = rows1.filter((r) => r.item_code === "BEAN-SPROUT");
      expect(sprout).toHaveLength(1);
      expect(sprout[0]).toMatchObject({ is_short: true, lot_code: null });
      expect(Number(sprout[0].usable_qty)).toBe(0);
      expect(rows1.filter((r) => r.item_code === "HOLY-BASIL").map((r) => r.lot_code)).toEqual(["CW-BASIL-B"]);

      // Shipping it anyway fails as a whole: no transfer, no movement, the request stays approved.
      await approve(s, "U-WH", rq1);
      const before = await movementCount(s);
      await expect(ship(s, "U-WH", rq1, "SHIP-RQ1")).rejects.toThrow("insufficient_stock");
      expect(await movementCount(s)).toBe(before);
      expect(await s.admin((sql) => sql`select 1 from transfers where request_id = ${rq1}`)).toHaveLength(0);
      expect((await s.admin((sql) => sql`select status from replenishment_requests where id = ${rq1}`))[0].status).toBe(
        "approved",
      );
    });
  });

  it("08: only the warehouse ships, only approved requests, and not twice", async () => {
    await scenario(async (s) => {
      const rq2 = await requestId(s, "RQ-2609-002");
      const rq1 = await requestId(s, "RQ-2609-001");
      await expect(ship(s, "U-MGR-SIAM", rq2, "SHIP-A")).rejects.toThrow("forbidden");
      await expect(ship(s, "U-ADMIN", rq2, "SHIP-B")).rejects.toThrow("forbidden");
      await expect(ship(s, "U-WH", rq1, "SHIP-C")).rejects.toThrow("request_not_approved");
      await expect(ship(s, "U-WH", rq2, " ")).rejects.toThrow("idempotency_key_required");
      await ship(s, "U-WH", rq2, "SHIP-D");
      await expect(ship(s, "U-WH", rq2, "SHIP-E")).rejects.toThrow("request_not_approved");
      // The same key for another request is a conflict, not a silent duplicate.
      await approve(s, "U-WH", rq1, [{ item: "BEAN-SPROUT", qty_approved: 0 }], "ส่งรอบหน้า");
      await expect(ship(s, "U-WH", rq1, "SHIP-D")).rejects.toThrow("idempotency_conflict");
    });
  });

  it("08: receiving checks every line: no more than shipped, a note for a shortfall, the branch's own roles only", async () => {
    await scenario(async (s) => {
      const { shipped } = await shipS03(s);
      const full = receiveInput.lines.map((l) => ({ item: l.item, qty_received: shipExpect.lot_picks[l.item].reduce((n, p) => n + p.qty, 0) }));
      const t = shipped.transfer_id;
      await expect(receive(s, "U-MGR-ARI", t, full, "R1")).rejects.toThrow("forbidden");
      await expect(receive(s, "U-WH", t, full, "R2")).rejects.toThrow("forbidden");
      await expect(
        receive(s, "U-MGR-SIAM", t, full.map((l) => (l.item === "PORK-MINCED" ? { ...l, qty_received: l.qty_received + 1 } : l)), "R3"),
      ).rejects.toThrow("transfer_over_receipt");
      await expect(
        receive(s, "U-MGR-SIAM", t, full.map((l) => (l.item === "PORK-MINCED" ? { ...l, qty_received: 9000 } : l)), "R4"),
      ).rejects.toThrow("discrepancy_note_required");
      await expect(receive(s, "U-MGR-SIAM", t, full.slice(1), "R5")).rejects.toThrow("invalid_input");
      await expect(receive(s, "U-MGR-SIAM", t, [...full, { item: "BEAN-SPROUT", qty_received: 1 }], "R6")).rejects.toThrow(
        "invalid_input",
      );
      await expect(receive(s, "U-MGR-SIAM", t, [...full, full[0]], "R7")).rejects.toThrow("invalid_input");
      await expect(
        receive(s, "U-MGR-SIAM", t, full.map((l) => ({ ...l, location: "ARI-FRIDGE" })), "R8"),
      ).rejects.toThrow("invalid_input");
      expect(await inTransit(s, "PORK-MINCED")).toBe(10000);

      // Branch staff may receive too. Rice 46 of 50 kg: the picks fill in pick order, so the
      // shortfall is taken from the last lot picked (CW-RICE-B) and valued at its cost.
      const short = full.map((l) =>
        l.item === "JASMINE-RICE"
          ? { ...l, qty_received: 46000, note: "กระสอบขาด", location: "SIAM-DRY" }
          : l,
      );
      const res = await receive(s, "U-STAFF-SIAM", t, short, "R9");
      const rice = res.lines.find((l) => l.item === "JASMINE-RICE")!;
      expect(rice.lots.map((l) => ({ from: l.from_lot, qty: Number(l.qty) }))).toEqual([
        { from: "CW-RICE-A", qty: 45000 },
        { from: "CW-RICE-B", qty: 1000 },
      ]);
      expect(res.discrepancies).toHaveLength(1);
      expect(Number(res.discrepancies[0].qty_diff)).toBe(4000);
      expect(Number(res.discrepancies[0].value_thb)).toBeCloseTo(4000 * lotOf("CW-RICE-B").unit_cost_thb, 4);
      expect(await available(s, "BR-SIAM", "JASMINE-RICE")).toBe(lotOf("SIAM-RICE-A").qty + 46000);
    });
  });

  it("08: a lost line can be received as 0; it creates no branch lot and the whole line is a discrepancy", async () => {
    await scenario(async (s) => {
      const { shipped } = await shipS03(s);
      const lines = receiveInput.lines.map((l) =>
        l.item === "HOLY-BASIL" ? { item: l.item, qty_received: 0, note: "ไม่มีในรถ" } : { item: l.item, qty_received: shipExpect.lot_picks[l.item].reduce((n, p) => n + p.qty, 0) },
      );
      const res = await receive(s, "U-MGR-SIAM", shipped.transfer_id, lines, "R-LOST");
      expect(res.lines.find((l) => l.item === "HOLY-BASIL")!.lots).toEqual([]);
      expect(await s.admin((sql) => sql`select 1 from lots where code like ${"%CW-BASIL-B"} and source_type = 'transfer'`)).toHaveLength(0);
      expect(res.discrepancies.map((d) => [d.item, Number(d.qty_diff)])).toEqual([["HOLY-BASIL", 1000]]);
    });
  });

  it("08: the warehouse resolves a discrepancy with its finding; it is audited and cannot be resolved twice", async () => {
    await scenario(async (s) => {
      const { shipped } = await shipS03(s);
      await receive(s, receiveStep.actor, shipped.transfer_id, receiveInput.lines, receiveInput.idempotency_key);
      const [{ id }] = await s.admin((sql) => sql`select id from transfer_discrepancies where transfer_id = ${shipped.transfer_id}`);
      const resolve = (user: string, text: string) =>
        s.as(user, (sql) => sql`select public.resolve_transfer_discrepancy(${id}::uuid, ${text}) as status`);
      await expect(resolve("U-MGR-SIAM", "ok")).rejects.toThrow("forbidden");
      await expect(resolve("U-WH", "")).rejects.toThrow("reason_required");
      expect((await resolve("U-WH", "ถุงรั่วระหว่างขนส่ง แจ้งผู้ขนส่งแล้ว"))[0].status).toBe("resolved");
      await expect(resolve("U-WH", "อีกครั้ง")).rejects.toThrow("discrepancy_resolved");
      const [d] = await s.as(
        "U-MGR-SIAM",
        (sql) => sql`select status, resolution from transfer_discrepancies where id = ${id}`,
      );
      expect(d).toEqual({ status: "resolved", resolution: "ถุงรั่วระหว่างขนส่ง แจ้งผู้ขนส่งแล้ว" });
      const audit = await s.as(
        "U-MGR-SIAM",
        (sql) => sql`select action, entity_id, reason from audit_log where entity = 'transfer_discrepancy'`,
      );
      expect(audit).toEqual([
        { action: "resolve", entity_id: `${shipped.transfer_code}/PORK-MINCED`, reason: "ถุงรั่วระหว่างขนส่ง แจ้งผู้ขนส่งแล้ว" },
      ]);
      // Resolving moves no stock.
      expect(await available(s, "BR-SIAM", "PORK-MINCED")).toBe(receiveExpect.available["BR-SIAM"]["PORK-MINCED"]);
    });
  });
});
