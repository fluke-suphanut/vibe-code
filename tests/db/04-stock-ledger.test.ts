import { describe, expect, it } from "vitest";
import { MOCK_NOW, mock, scenario as mockScenario } from "../../mock-data";
import { openingKey } from "../../scripts/seed/modules/04-opening-stock";
import { db, scenario, type Scenario } from "../helpers/db";

type Pick = { lot: string; qty: number };
const picksOf = (rows: { lot_code: string; qty: string }[]): Pick[] =>
  rows.map((r) => ({ lot: r.lot_code, qty: Number(r.qty) }));

// S03 step 1 is the oracle for the lot picker: what ship_transfer (ticket 08) must pick at CW.
const s03 = mockScenario("S03").steps[0].expect as {
  lot_picks: Record<string, (Pick & { why?: string })[]>;
  available: Record<string, Record<string, number>>;
};
const wanted = (item: string) => s03.lot_picks[item].map(({ lot, qty }) => ({ lot, qty }));
const total = (item: string) => s03.lot_picks[item].reduce((n, p) => n + p.qty, 0);

const pick = (s: Scenario, site: string, item: string, qty: number) =>
  s.admin(
    (sql) => sql<{ lot_code: string; qty: string }[]>`
      select lot_code, qty from app.pick_lots(
        (select id from sites where code = ${site}), (select id from items where code = ${item}), ${qty})`,
  );

const movementCount = async (s: Scenario) =>
  Number((await s.admin((sql) => sql`select count(*) as n from stock_movements`))[0].n);

const lotQty = async (s: Scenario, lot: string) =>
  Number((await s.admin((sql) => sql`select qty_on_hand from lots where code = ${lot}`))[0].qty_on_hand);

const available = async (s: Scenario, site: string, item: string) => {
  const [row] = await s.admin(
    (sql) => sql`select available_qty from stock_balances where site_code = ${site} and item_code = ${item}`,
  );
  return Number(row?.available_qty ?? 0);
};

describe("04 opening balance (seed through post_opening_balance)", () => {
  it("04: seeds 78 opening lots, each with one opening_balance movement posted by U-ADMIN at as_of", async () => {
    await scenario(async (s) => {
      const rows = await s.admin(
        (sql) => sql<{ code: string; location: string; item: string; qty: string; unit_cost_thb: string; expires_on: string; received_at: Date; movements: number; movement_type: string; occurred_at: Date; actor: string; source_id: string }[]>`
          select l.code, loc.code as location, i.code as item, m.qty, l.unit_cost_thb, l.expires_on::text, l.received_at,
                 count(*) over (partition by l.id)::int as movements, m.movement_type, m.occurred_at, u.code as actor, m.source_id
            from lots l
            join locations loc on loc.id = l.location_id
            join items i on i.id = l.item_id
            join stock_movements m on m.lot_id = l.id
            join app_users u on u.id = m.actor_id
           order by l.code`,
      );
      expect(rows).toHaveLength(mock.opening.lots.length);
      expect(rows).toHaveLength(78);
      const byCode = new Map(rows.map((r) => [r.code, r]));
      for (const l of mock.opening.lots) {
        const r = byCode.get(l.lot_code)!;
        expect(r, l.lot_code).toBeDefined();
        expect({
          location: r.location,
          item: r.item,
          qty: Number(r.qty),
          cost: Number(r.unit_cost_thb),
          expires_on: r.expires_on,
          received_at: r.received_at.toISOString(),
          movements: r.movements,
          type: r.movement_type,
          occurred_at: r.occurred_at.toISOString(),
          actor: r.actor,
          source: r.source_id,
        }).toEqual({
          location: l.location,
          item: l.item,
          qty: l.qty,
          cost: l.unit_cost_thb,
          expires_on: l.expires_on,
          received_at: new Date(l.received_at).toISOString(),
          movements: 1,
          type: "opening_balance",
          occurred_at: new Date(mock.opening.as_of).toISOString(),
          actor: mock.opening.posted_by,
          source: openingKey(l.lot_code),
        });
      }
      const [{ n }] = await s.admin(
        (sql) => sql`select count(*)::int as n from command_log where command = 'post_opening_balance' and result is not null`,
      );
      expect(n).toBe(78);
    });
  });

  it("04: replaying an opening balance key returns the first result and writes nothing", async () => {
    await scenario(async (s) => {
      const lot = mock.opening.lots.find((l) => l.lot_code === "CW-PORK-A")!;
      const before = await movementCount(s);
      const [{ r }] = await s.as(
        "U-ADMIN",
        (sql) => sql`select post_opening_balance(
          (select id from locations where code = ${lot.location}), (select id from items where code = ${lot.item}),
          ${lot.lot_code}, ${lot.qty}, ${lot.unit_cost_thb}, ${lot.received_at}, ${lot.expires_on}, ${openingKey(lot.lot_code)}) as r`,
      );
      expect(r).toMatchObject({ result: "duplicate", lot_code: "CW-PORK-A", qty: lot.qty });
      expect(await movementCount(s)).toBe(before);
      expect(await lotQty(s, "CW-PORK-A")).toBe(lot.qty);

      // The same replay from a session in another TimeZone is still the same request.
      const [{ r: again }] = await s.as("U-ADMIN", async (sql) => {
        await sql`set local timezone = 'Asia/Bangkok'`;
        return sql`select post_opening_balance(
          (select id from locations where code = ${lot.location}), (select id from items where code = ${lot.item}),
          ${lot.lot_code}, ${lot.qty}, ${lot.unit_cost_thb}, ${lot.received_at}, ${lot.expires_on}, ${openingKey(lot.lot_code)}) as r`;
      });
      expect(again).toMatchObject({ result: "duplicate", lot_code: "CW-PORK-A", qty: lot.qty });
      expect(await movementCount(s)).toBe(before);

      // Same key, different input: refused rather than silently ignored.
      await expect(
        s.as(
          "U-ADMIN",
          (sql) => sql`select post_opening_balance(
            (select id from locations where code = ${lot.location}), (select id from items where code = ${lot.item}),
            ${lot.lot_code}, 1, ${lot.unit_cost_thb}, ${lot.received_at}, ${lot.expires_on}, ${openingKey(lot.lot_code)})`,
        ),
      ).rejects.toThrow("idempotency_conflict");
    });
  });

  it("04: a new opening lot creates the lot and one movement; bad input and non-admins are refused", async () => {
    await scenario(async (s) => {
      const call = (user: string, code: string, qty: number, key: string, expires = "2026-10-10") =>
        s.as(
          user,
          (sql) => sql`select post_opening_balance(
            (select id from locations where code = 'SIAM-DRY'), (select id from items where code = 'GARLIC'),
            ${code}, ${qty}, 0.09, '2026-09-23T03:00:00Z', ${expires}, ${key}) as r`,
        );
      const [{ r }] = await call("U-ADMIN", "SIAM-GARLIC-T", 1500, "T-OPEN-1");
      expect(r).toMatchObject({ result: "ok", lot_code: "SIAM-GARLIC-T", qty: 1500 });
      expect(await lotQty(s, "SIAM-GARLIC-T")).toBe(1500);
      const [m] = await s.admin(
        (sql) => sql`select m.movement_type, m.qty, u.code as actor from stock_movements m
                     join app_users u on u.id = m.actor_id where m.source_id = 'T-OPEN-1'`,
      );
      expect({ ...m, qty: Number(m.qty) }).toEqual({ movement_type: "opening_balance", qty: 1500, actor: "U-ADMIN" });

      await expect(call("U-ADMIN", "SIAM-GARLIC-T", 10, "T-OPEN-2")).rejects.toThrow("duplicate_code");
      await expect(call("U-ADMIN", "SIAM-GARLIC-U", 0, "T-OPEN-3")).rejects.toThrow("invalid_input");
      await expect(call("U-ADMIN", "SIAM-GARLIC-U", 10, "")).rejects.toThrow("idempotency_key_required");
      await expect(call("U-ADMIN", "SIAM-GARLIC-U", 10, "T-OPEN-4", "2026-09-01")).rejects.toThrow("invalid_input");
      for (const user of ["U-MGR-SIAM", "U-WH", "U-EXEC"]) {
        await expect(call(user, "SIAM-GARLIC-V", 10, `T-OPEN-${user}`)).rejects.toThrow("forbidden");
      }
      await expect(call(null as unknown as string, "SIAM-GARLIC-V", 10, "T-OPEN-ANON")).rejects.toThrow(
        /permission denied/,
      );
    });
  });
});

describe("04 lot picker (FEFO / FIFO, expired lots skipped, no partial picks)", () => {
  it("04 (S03): coconut milk 5000 ml at CW picks CW-COCONUT-B — FEFO, expires first though received later", async () => {
    await scenario(async (s) => {
      expect(total("COCONUT-MILK")).toBe(5000);
      expect(picksOf(await pick(s, "CW", "COCONUT-MILK", total("COCONUT-MILK")))).toEqual(wanted("COCONUT-MILK"));
      expect(wanted("COCONUT-MILK")).toEqual([{ lot: "CW-COCONUT-B", qty: 5000 }]);
    });
  });

  it("04 (S03): jasmine rice 50000 g at CW picks CW-RICE-A 45000 + CW-RICE-B 5000 — FIFO, oldest first", async () => {
    await scenario(async (s) => {
      expect(total("JASMINE-RICE")).toBe(50000);
      expect(picksOf(await pick(s, "CW", "JASMINE-RICE", 50000))).toEqual(wanted("JASMINE-RICE"));
      expect(wanted("JASMINE-RICE")).toEqual([
        { lot: "CW-RICE-A", qty: 45000 },
        { lot: "CW-RICE-B", qty: 5000 },
      ]);
    });
  });

  it("04 (S03): holy basil 1000 g at CW skips expired CW-BASIL-A and picks CW-BASIL-B", async () => {
    await scenario(async (s) => {
      expect(picksOf(await pick(s, "CW", "HOLY-BASIL", total("HOLY-BASIL")))).toEqual(wanted("HOLY-BASIL"));
      expect(wanted("HOLY-BASIL")).toEqual([{ lot: "CW-BASIL-B", qty: 1000 }]);
    });
  });

  it("04 (S03): every S03 pick matches the oracle, and consuming it leaves CW pork at the expected balance", async () => {
    await scenario(async (s) => {
      for (const item of Object.keys(s03.lot_picks)) {
        const rows = await s.admin(
          (sql) => sql<{ lot_code: string; qty: string; movement_id: string }[]>`
            select lot_code, qty, movement_id from app.consume_lots(
              (select id from sites where code = 'CW'), (select id from items where code = ${item}), ${total(item)},
              'transfer_out', 'test', 'S03-PICK', null, null, 'test')`,
        );
        expect(picksOf(rows), item).toEqual(wanted(item));
      }
      expect(await available(s, "CW", "PORK-MINCED")).toBe(s03.available.CW["PORK-MINCED"]);
      // Branch stock is untouched: shipped stock is in transit, in neither site's balance.
      const siam = mockScenario("S05").steps[0].expect as { available: Record<string, Record<string, number>> };
      expect(await available(s, "BR-SIAM", "PORK-MINCED")).toBe(siam.available["BR-SIAM"]["PORK-MINCED"]);
    });
  });

  it("04: a lot expiring today is still picked first under FEFO (SIAM-PORK-A)", async () => {
    await scenario(async (s) => {
      expect(picksOf(await pick(s, "BR-SIAM", "PORK-MINCED", 300))).toEqual([{ lot: "SIAM-PORK-A", qty: 300 }]);
      expect(picksOf(await pick(s, "BR-SIAM", "PORK-MINCED", 1500))).toEqual([
        { lot: "SIAM-PORK-A", qty: 1200 },
        { lot: "SIAM-PORK-B", qty: 300 },
      ]);
      // A day later SIAM-PORK-A has expired and is skipped.
      await s.setNow("2026-09-25T03:00:00Z");
      expect(picksOf(await pick(s, "BR-SIAM", "PORK-MINCED", 300))).toEqual([{ lot: "SIAM-PORK-B", qty: 300 }]);
    });
  });

  it("04: asking for more than usable stock raises insufficient_stock and writes no movement", async () => {
    await scenario(async (s) => {
      const before = await movementCount(s);
      // CW basil: 5500 on hand, but CW-BASIL-A (3000) has expired, so only 2500 is usable.
      const err = await s
        .admin(
          (sql) => sql`select * from app.consume_lots(
            (select id from sites where code = 'CW'), (select id from items where code = 'HOLY-BASIL'), 3000,
            'transfer_out', 'test', 'OVER', null, null, 'test')`,
        )
        .catch((e: { message: string; detail: string }) => e);
      expect((err as { message: string }).message).toBe("insufficient_stock");
      expect(JSON.parse((err as { detail: string }).detail)).toEqual({
        item: "HOLY-BASIL",
        required: 3000,
        available: 2500,
      });
      expect(await movementCount(s)).toBe(before);
      expect(await lotQty(s, "CW-BASIL-B")).toBe(2500);

      // Only expired stock: nothing usable at all.
      await expect(pick(s, "CW", "STRAW-MUSHROOM", 1)).rejects.toThrow("insufficient_stock");
      // Another site's stock never counts.
      await expect(pick(s, "BR-THONGLOR", "SHRIMP", 360)).rejects.toThrow("insufficient_stock");
      await expect(pick(s, "CW", "PORK-MINCED", 0)).rejects.toThrow("invalid_input");
      expect(await movementCount(s)).toBe(before);
    });
  });

  it("04: picked lots stay locked (for update) until the picking transaction ends", async () => {
    const a = await db().reserve();
    const b = await db().reserve();
    const pickCoconut = (conn: typeof a) =>
      conn`select lot_code from app.pick_lots((select id from sites where code = 'CW'),
             (select id from items where code = 'COCONUT-MILK'), 5000)`;
    try {
      await a`begin`;
      await a`select set_config('app.now', ${MOCK_NOW}, true)`;
      expect((await pickCoconut(a)).map((r) => r.lot_code)).toEqual(["CW-COCONUT-B"]);
      await b`begin`;
      await b`select set_config('app.now', ${MOCK_NOW}, true)`;
      await b`set local lock_timeout = '300ms'`;
      await expect(pickCoconut(b)).rejects.toThrow(/lock timeout/);
      await b`rollback`;
      await a`rollback`;
      await b`begin`;
      await b`select set_config('app.now', ${MOCK_NOW}, true)`;
      expect((await pickCoconut(b)).map((r) => r.lot_code)).toEqual(["CW-COCONUT-B"]);
    } finally {
      await a`rollback`.catch(() => {});
      await b`rollback`.catch(() => {});
      a.release();
      b.release();
    }
  });

  it("04: reserved stock is not picked and not available", async () => {
    await scenario(async (s) => {
      await s.admin((sql) => sql`update lots set qty_reserved = 12000 where code = 'CW-COCONUT-B'`);
      expect(picksOf(await pick(s, "CW", "COCONUT-MILK", 5000))).toEqual([{ lot: "CW-COCONUT-A", qty: 5000 }]);
      const [b] = await s.admin(
        (sql) => sql`select on_hand_qty, reserved_qty, available_qty from stock_balances where site_code = 'CW' and item_code = 'COCONUT-MILK'`,
      );
      expect([b.on_hand_qty, b.reserved_qty, b.available_qty].map(Number)).toEqual([24000, 12000, 12000]);
    });
  });
});

describe("04 ledger is append-only", () => {
  it("04: app roles cannot insert, update or delete movements or lots directly", async () => {
    await scenario(async (s) => {
      await expect(s.as("U-ADMIN", (sql) => sql`update stock_movements set qty = 1`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(s.as("U-ADMIN", (sql) => sql`delete from stock_movements`)).rejects.toThrow(/permission denied/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`update lots set qty_on_hand = 999999 where code = 'CW-PORK-A'`),
      ).rejects.toThrow(/permission denied/);
      await expect(
        s.as(
          "U-WH",
          (sql) => sql`insert into stock_movements (occurred_at, movement_type, site_id, location_id, item_id, lot_id, qty, unit_cost_thb, source_type, source_id)
                      select now(), 'receipt', site_id, location_id, item_id, id, 5, 0, 'x', 'x' from lots where code = 'CW-PORK-A'`,
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(s.as("U-WH", (sql) => sql`select app.post_movement(null, 'receipt', 1, 'x', 'x')`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        s.as(
          "U-WH",
          (sql) => sql`select * from app.pick_lots((select id from sites where code = 'CW'), (select id from items where code = 'SHRIMP'), 1)`,
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("04: even the table owner cannot update, delete or truncate a movement (trigger)", async () => {
    await scenario(async (s) => {
      await expect(s.admin((sql) => sql`update stock_movements set note = 'x'`)).rejects.toThrow("ledger_immutable");
      await expect(s.admin((sql) => sql`delete from stock_movements`)).rejects.toThrow("ledger_immutable");
      await expect(s.admin((sql) => sql`truncate stock_movements cascade`)).rejects.toThrow("ledger_immutable");
    });
  });

  it("04: a movement that would overdraw its lot is rejected", async () => {
    await scenario(async (s) => {
      await expect(
        s.admin(
          (sql) => sql`select app.post_movement((select id from lots where code = 'ARI-SPROUT-A'), 'waste', -2501, 'test', 'x', null, null, 'test')`,
        ),
      ).rejects.toThrow("insufficient_stock");
    });
  });

  it("04: a reversal returns stock to the same lot, at most once, and counts against the original type", async () => {
    await scenario(async (s) => {
      const [{ id }] = await s.admin(
        (sql) => sql`select app.post_movement((select id from lots where code = 'SIAM-PORK-A'), 'sale', -300, 'pos_line', 'T/L1', null, null, 'pos:TEST') as id`,
      );
      expect(await available(s, "BR-SIAM", "PORK-MINCED")).toBe(2700);
      const reverse = (qty: number, lot = "SIAM-PORK-A") =>
        s.admin(
          (sql) => sql`select app.post_movement((select id from lots where code = ${lot}), 'reversal', ${qty}, 'pos_line', 'T/L1-cancel', null, ${id}, 'pos:TEST')`,
        );
      await expect(reverse(300, "SIAM-PORK-B")).rejects.toThrow("invalid_reversal");
      await expect(reverse(-300)).rejects.toThrow("invalid_reversal");
      await reverse(100);
      await reverse(200);
      await expect(reverse(1)).rejects.toThrow("already_reversed");
      const [b] = await s.admin(
        (sql) => sql`select qty_used, available_qty from stock_balances where site_code = 'BR-SIAM' and item_code = 'PORK-MINCED'`,
      );
      expect([Number(b.qty_used), Number(b.available_qty)]).toEqual([0, 3000]);
    });
  });
});

describe("04 available stock (spec §6)", () => {
  it("04: balances follow the §6 formula per lot, location and site, and match the lot cache", async () => {
    await scenario(async (s) => {
      const lot = (code: string) => s.admin((sql) => sql`select id from lots where code = ${code}`).then((r) => r[0].id);
      const siamPorkB = await lot("SIAM-PORK-B");
      await s.admin(async (sql) => {
        await sql`select app.post_movement(${siamPorkB}, 'sale', -150, 'pos_line', 'E/L1', null, null, 'pos:TEST')`;
        await sql`select app.post_movement(${siamPorkB}, 'waste', -100, 'waste_record', 'W1', null, null, 'test')`;
        await sql`select app.post_movement(${siamPorkB}, 'count_adjustment', -50, 'stock_count', 'SC1', null, null, 'test')`;
        await sql`select app.post_movement(${siamPorkB}, 'restock_inspected', 20, 'pos_line', 'E/L1', null, null, 'test')`;
      });
      const [b] = await s.admin(
        (sql) => sql`select * from lot_balances where lot_code = 'SIAM-PORK-B'`,
      );
      const opening = mock.opening.lots.find((l) => l.lot_code === "SIAM-PORK-B")!.qty;
      expect({
        received: Number(b.qty_received),
        used: Number(b.qty_used),
        wasted: Number(b.qty_wasted),
        adjusted: Number(b.qty_adjusted),
        restocked: Number(b.qty_restocked),
        on_hand: Number(b.on_hand_qty),
        available: Number(b.available_qty),
      }).toEqual({
        received: opening,
        used: 150,
        wasted: 100,
        adjusted: -50,
        restocked: 20,
        on_hand: opening - 150 - 100 - 50 + 20,
        available: opening - 150 - 100 - 50 + 20,
      });

      const mismatched = await s.admin(
        (sql) => sql`select l.code from lots l join lot_balances b on b.lot_id = l.id where b.on_hand_qty <> l.qty_on_hand`,
      );
      expect(mismatched).toEqual([]);

      const [loc] = await s.admin(
        (sql) => sql`select available_qty from location_stock_balances where location_code = 'SIAM-FRIDGE' and item_code = 'PORK-MINCED'`,
      );
      const [site] = await s.admin(
        (sql) => sql`select available_qty, lot_count from stock_balances where site_code = 'BR-SIAM' and item_code = 'PORK-MINCED'`,
      );
      expect(Number(loc.available_qty)).toBe(3000 - 280);
      expect(Number(site.available_qty)).toBe(3000 - 280);
      expect(Number(site.lot_count)).toBe(2);
    });
  });

  it("04: opening balances per site × item equal the sum of opening lots", async () => {
    await scenario(async (s) => {
      const siteOf = new Map(mock.master.locations.map((l) => [l.code, l.site]));
      const want = new Map<string, number>();
      for (const l of mock.opening.lots) {
        const k = `${siteOf.get(l.location)}|${l.item}`;
        want.set(k, (want.get(k) ?? 0) + l.qty);
      }
      const rows = await s.admin((sql) => sql`select site_code, item_code, on_hand_qty from stock_balances`);
      expect(new Map(rows.map((r) => [`${r.site_code}|${r.item_code}`, Number(r.on_hand_qty)]))).toEqual(want);
    });
  });

  it("04 (S07): expiry status marks expired and near-expiry lots against app.today()", async () => {
    await scenario(async (s) => {
      const s07 = mockScenario("S07").steps[0].expect as { expired_includes: string[]; near_expiry_includes: string[] };
      const rows = await s.as(
        "U-EXEC",
        (sql) => sql<{ lot_code: string; expiry_status: string }[]>`select lot_code, expiry_status from lot_balances`,
      );
      const status = new Map(rows.map((r) => [r.lot_code, r.expiry_status]));
      for (const c of s07.expired_includes) expect(status.get(c), c).toBe("expired");
      for (const c of s07.near_expiry_includes) expect(status.get(c), c).toBe("near_expiry");
      expect(status.get("CW-RICE-A")).toBe("ok");

      const [basil] = await s.admin(
        (sql) => sql`select on_hand_qty, available_qty, usable_qty, expired_qty from stock_balances where site_code = 'CW' and item_code = 'HOLY-BASIL'`,
      );
      expect([basil.on_hand_qty, basil.available_qty, basil.usable_qty, basil.expired_qty].map(Number)).toEqual([
        5500, 5500, 2500, 3000,
      ]);
    });
  });
});

describe("04 access (S08 read_stock / adjust_stock)", () => {
  const s08 = mockScenario("S08").steps;
  const readStock = (s: Scenario, user: string, site: string) =>
    s.as(user, (sql) => sql`select lot_code from lot_balances where site_code = ${site}`);

  it("S08: U-MGR-SIAM reads 0 stock rows at BR-ARI but reads BR-SIAM; U-EXEC reads BR-ARI", async () => {
    await scenario(async (s) => {
      for (const step of s08.filter((x) => x.command === "read_stock")) {
        const site = (step.input as { site: string }).site;
        const expect_ = step.expect as { rows?: number; rows_gt?: number };
        const rows = await readStock(s, step.actor, site);
        if (expect_.rows !== undefined) expect(rows.length, `${step.actor} ${site}`).toBe(expect_.rows);
        if (expect_.rows_gt !== undefined) expect(rows.length, `${step.actor} ${site}`).toBeGreaterThan(expect_.rows_gt);
      }
      // The same holds for every stock read, not only lot_balances.
      for (const table of ["lots", "stock_movements", "stock_balances", "location_stock_balances", "stock_movement_history"]) {
        const [{ n }] = await s.as(
          "U-MGR-SIAM",
          (sql) => sql`select count(*)::int as n from ${sql("public." + table)} where site_id = (select id from sites where code = 'BR-ARI')`,
        );
        expect(n, table).toBe(0);
      }
      const sites = await s.as("U-MGR-SIAM", (sql) => sql`select distinct site_code from stock_balances`);
      expect(sites.map((r) => r.site_code)).toEqual(["BR-SIAM"]);
      await expect(s.as(null, (sql) => sql`select * from lot_balances`)).rejects.toThrow(/permission denied/);
    });
  });

  it("S08: U-STAFF-SIAM cannot adjust stock (forbidden) and nothing changes", async () => {
    await scenario(async (s) => {
      const step = s08.find((x) => x.command === "adjust_stock")!;
      const input = step.input as { lot: string; qty: number; reason: string };
      const before = await movementCount(s);
      await expect(
        s.as(
          step.actor,
          (sql) => sql`select adjust_stock((select id from lots where code = ${input.lot}), ${input.qty}, ${input.reason}, 'S08-ADJ')`,
        ),
      ).rejects.toThrow((step.expect as { error: string }).error);
      for (const user of ["U-MGR-SIAM", "U-WH", "U-EXEC"]) {
        await expect(
          s.as(user, (sql) => sql`select adjust_stock((select id from lots where code = ${input.lot}), -1, 'x', ${user})`),
        ).rejects.toThrow("forbidden");
      }
      expect(await movementCount(s)).toBe(before);
    });
  });

  it("04: admin adjusts a lot with a reason; the replay is a no-op and the change is audited", async () => {
    await scenario(async (s) => {
      const adjust = (qty: number, reason: string, key = "ADJ-1") =>
        s.as(
          "U-ADMIN",
          (sql) => sql`select adjust_stock((select id from lots where code = 'SIAM-PORK-A'), ${qty}, ${reason}, ${key}) as r`,
        );
      await expect(adjust(-100, "  ", "ADJ-0")).rejects.toThrow("reason_required");
      const [{ r }] = await adjust(-100, "ชั่งใหม่");
      expect(r).toMatchObject({ result: "ok", qty: -100, qty_on_hand: 1100 });
      const [{ r: again }] = await adjust(-100, "ชั่งใหม่");
      expect(again).toMatchObject({ result: "duplicate", movement_id: r.movement_id });
      expect(await lotQty(s, "SIAM-PORK-A")).toBe(1100);
      await expect(adjust(-5000, "มากเกิน", "ADJ-2")).rejects.toThrow("insufficient_stock");

      const [m] = await s.as(
        "U-MGR-SIAM",
        (sql) => sql`select movement_type, qty, balance_after, actor_name, note from stock_movement_history where id = ${r.movement_id}`,
      );
      expect({ ...m, qty: Number(m.qty), balance_after: Number(m.balance_after) }).toEqual({
        movement_type: "adjustment",
        qty: -100,
        balance_after: 1100,
        actor_name: mock.master.users.find((u) => u.code === "U-ADMIN")!.name_th,
        note: "ชั่งใหม่",
      });
      const [audit] = await s.admin(
        (sql) => sql`select action, reason, before, after from audit_log where entity = 'lot' and entity_id = 'SIAM-PORK-A' and action = 'adjust'`,
      );
      expect(audit).toMatchObject({ action: "adjust", reason: "ชั่งใหม่", before: { qty_on_hand: 1200 } });
    });
  });
});
