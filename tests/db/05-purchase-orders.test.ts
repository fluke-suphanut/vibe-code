import { describe, expect, it } from "vitest";
import { mock } from "../../mock-data";
import { scenario, type Scenario } from "../helpers/db";

type Sql = Parameters<Parameters<Scenario["as"]>[1]>[0];

const S01 = mock.scenarios.scenarios.find((x) => x.id === "S01")!;
const mockPo = (code: string) => mock.documents.purchase_orders.find((p) => p.code === code)!;
const unitsOf = (itemCode: string) => mock.master.items.find((i) => i.code === itemCode)!;
const factor = (itemCode: string, unit: string) => {
  const i = unitsOf(itemCode);
  return unit === i.base_unit ? 1 : i.units.find((u) => u.unit === unit)!.to_base;
};

const poId = (s: Scenario, code: string) => s.idOf("purchase_orders", code);
const statusOf = async (s: Scenario, code: string) =>
  (await s.admin((sql) => sql`select status from purchase_orders where code = ${code}`))[0].status as string;

/** The audit rows written for one PO, oldest first, with actor codes. */
const auditOf = (s: Scenario, code: string) =>
  s.admin(
    (sql) => sql<{ action: string; actor: string; reason: string | null; before: string | null; after: string }[]>`
      select a.action, u.code as actor, a.reason, a.before->>'status' as before, a.after->>'status' as after,
             s.code as site
        from audit_log a join app_users u on u.id = a.actor_id left join sites s on s.id = a.site_id
       where a.entity = 'purchase_order' and a.entity_id = ${code}
       order by a.id`,
  );

type LineInput = { item: string; qty: number | string; unit: string; price?: number | string | null; note?: string };

async function linesJson(s: Scenario, lines: LineInput[]) {
  const out = [];
  for (const l of lines) {
    out.push({
      item_id: await s.idOf("items", l.item),
      qty: l.qty,
      purchase_unit: l.unit,
      ...(l.price !== undefined ? { unit_price_thb: l.price } : {}),
      ...(l.note ? { note: l.note } : {}),
    });
  }
  return out;
}

/** Calls save_po as `user`; returns the PO id. */
async function savePo(
  s: Scenario,
  user: string,
  opts: {
    id?: string | null;
    site?: string;
    supplier?: string;
    reason?: string;
    expectedOn?: string | null;
    lines: LineInput[];
  },
) {
  const site = await s.idOf("sites", opts.site ?? "CW");
  const supplier = await s.idOf("suppliers", opts.supplier ?? "SUP-VEG");
  const lines = await linesJson(s, opts.lines);
  const [row] = await s.as(
    user,
    (sql: Sql) =>
      sql`select public.save_po(${opts.id ?? null}::uuid, ${site}::uuid, ${supplier}::uuid,
                                ${opts.reason ?? "สั่งเติมสต็อก"}::text, ${opts.expectedOn ?? null}::date,
                                ${sql.json(lines)}::jsonb) as id`,
  );
  return row.id as string;
}

const run = (s: Scenario, user: string, fn: string, id: string, arg?: string | null) =>
  s.as(user, async (sql: Sql) => {
    const rows =
      arg === undefined
        ? await sql`select public.${sql.unsafe(fn)}(${id}::uuid) as status`
        : await sql`select public.${sql.unsafe(fn)}(${id}::uuid, ${arg}::text) as status`;
    return rows[0].status as string;
  });

describe("05 suppliers, purchase orders and approval", () => {
  it("05: seed loads suppliers, supplier prices and the 5 purchase orders from mock-data", async () => {
    await scenario(async (s) => {
      const suppliers = await s.admin((sql) => sql`select code, name_th, lead_time_days from suppliers order by code`);
      expect(suppliers.map((x) => x.code)).toEqual(mock.master.suppliers.map((x) => x.code).sort());

      const prices = await s.admin(
        (sql) => sql`
          select s.code as supplier, i.code as item, p.purchase_unit, p.price_thb, p.min_order_qty
            from supplier_prices p join suppliers s on s.id = p.supplier_id join items i on i.id = p.item_id`,
      );
      expect(prices).toHaveLength(mock.master.supplier_prices.length);
      for (const m of mock.master.supplier_prices) {
        const row = prices.find((p) => p.supplier === m.supplier && p.item === m.item)!;
        expect(row.purchase_unit).toBe(m.purchase_unit);
        expect(Number(row.price_thb)).toBe(m.price_thb);
        expect(Number(row.min_order_qty)).toBe(m.min_order_qty);
      }

      const pos = await s.admin(
        (sql) => sql`
          select po.code, po.status, s.code as supplier, site.code as site, po.reason, u.code as created_by,
                 po.rejection_reason,
                 (select coalesce(sum(amount_thb), 0) from purchase_order_lines l where l.po_id = po.id) as total,
                 (select jsonb_agg(jsonb_build_object('item', i.code, 'qty', l.qty, 'unit', l.purchase_unit,
                                   'qty_base', l.qty_base, 'price', l.unit_price_thb) order by l.line_no)
                    from purchase_order_lines l join items i on i.id = l.item_id where l.po_id = po.id) as lines
            from purchase_orders po join suppliers s on s.id = po.supplier_id join sites site on site.id = po.site_id
            join app_users u on u.id = po.created_by
           order by po.code`,
      );
      expect(pos).toHaveLength(5);
      for (const row of pos) {
        const m = mockPo(row.code);
        expect(row).toMatchObject({
          status: m.status,
          supplier: m.supplier,
          site: m.site,
          reason: m.reason,
          created_by: m.created_by,
        });
        expect(row.rejection_reason).toBe(m.rejection_reason ?? null);
        expect(Number(row.total)).toBe(m.lines.reduce((n, l) => n + l.qty * l.unit_price_thb, 0));
        expect(
          row.lines.map((l: Record<string, unknown>) => ({
            ...l,
            qty: Number(l.qty),
            qty_base: Number(l.qty_base),
            price: Number(l.price),
          })),
        ).toEqual(
          m.lines.map((l) => ({
            item: l.item,
            qty: l.qty,
            unit: l.purchase_unit,
            qty_base: l.qty * factor(l.item, l.purchase_unit),
            price: l.unit_price_thb,
          })),
        );
      }
      // 100 kg of minced pork on PO-2609-001 is 100000 g; receiving (ticket 07) compares against this.
      expect(pos.find((p) => p.code === "PO-2609-001")!.lines[0].qty_base).toBe(100000);
    });
  });

  it("S01: approval, self-approval ban and unapproved PO cannot be sent — every step", async () => {
    await scenario(async (s) => {
      for (const [n, step] of S01.steps.entries()) {
        const po = await poId(s, step.input!.po as string);
        const fn = step.command === "approve_po" ? "approve_po" : step.command === "send_po" ? "send_po" : null;
        if (!fn) throw new Error(`S01 step ${n + 1}: unknown command ${step.command}`);
        const expected = step.expect!;
        if (expected.error) {
          await expect(run(s, step.actor, fn, po), `step ${n + 1}`).rejects.toThrow(
            new RegExp(`^${expected.error as string}$`),
          );
        } else {
          expect(await run(s, step.actor, fn, po), `step ${n + 1}`).toBe(expected.po_status);
          expect(await statusOf(s, step.input!.po as string)).toBe(expected.po_status);
        }
      }
      // The failed steps changed nothing.
      expect(await statusOf(s, "PO-2609-004")).toBe("pending_approval");
      expect(await statusOf(s, "PO-2609-003")).toBe("draft");
      // The approval is audited with who, when and the before/after status.
      const log = await auditOf(s, "PO-2609-002");
      expect(log).toEqual([
        {
          action: "approve",
          actor: "U-APPROVER",
          reason: null,
          before: "pending_approval",
          after: "approved",
          site: "CW",
        },
      ]);
      const [po] = await s.admin(
        (sql) => sql`select u.code as approved_by, po.approved_at::text from purchase_orders po
                     join app_users u on u.id = po.approved_by where po.code = 'PO-2609-002'`,
      );
      expect(po).toEqual({ approved_by: "U-APPROVER", approved_at: "2026-09-24 03:00:00+00" });
    });
  });

  it("S01/§8.1: only an approved PO can be sent; sending is audited and cannot repeat", async () => {
    await scenario(async (s) => {
      for (const code of ["PO-2609-002", "PO-2609-003", "PO-2609-004", "PO-2609-005"]) {
        await expect(run(s, "U-PURCH", "send_po", await poId(s, code)), code).rejects.toThrow(/^po_not_approved$/);
      }
      const approved = await poId(s, "PO-2609-001");
      await expect(run(s, "U-APPROVER", "send_po", approved)).rejects.toThrow(/^forbidden$/);
      expect(await run(s, "U-PURCH", "send_po", approved)).toBe("sent");
      await expect(run(s, "U-PURCH", "send_po", approved)).rejects.toThrow(/^po_already_sent$/);
      expect(await auditOf(s, "PO-2609-001")).toEqual([
        { action: "send", actor: "U-PURCH", reason: null, before: "approved", after: "sent", site: "CW" },
      ]);
    });
  });

  it("05: full flow — create draft, submit, reject with reason, revise, resubmit, approve, send", async () => {
    await scenario(async (s) => {
      const id = await savePo(s, "U-PURCH", {
        supplier: "SUP-VEG",
        reason: "สมุนไพรสำหรับโปรโมชันต้มยำ",
        expectedOn: "2026-09-26",
        lines: [
          { item: "LEMONGRASS", qty: 3, unit: "kg" },
          { item: "GALANGAL", qty: 2, unit: "kg", price: 55 },
        ],
      });
      const [po] = await s.admin(
        (sql) => sql`select code, status, expected_on::text from purchase_orders where id = ${id}`,
      );
      expect(po).toEqual({ code: "PO-2609-006", status: "draft", expected_on: "2026-09-26" });

      expect(await run(s, "U-PURCH", "submit_po", id)).toBe("pending_approval");
      await expect(run(s, "U-PURCH", "submit_po", id)).rejects.toThrow(/^po_not_draft$/);
      // A pending PO cannot be edited.
      await expect(savePo(s, "U-PURCH", { id, lines: [{ item: "LEMONGRASS", qty: 1, unit: "kg" }] })).rejects.toThrow(
        /^po_not_editable$/,
      );

      await expect(run(s, "U-APPROVER", "reject_po", id, "  ")).rejects.toThrow(/^reason_required$/);
      expect(await run(s, "U-APPROVER", "reject_po", id, "ข่าแพงกว่าตลาด")).toBe("rejected");
      await expect(run(s, "U-APPROVER", "approve_po", id)).rejects.toThrow(/^po_not_pending$/);
      await expect(run(s, "U-PURCH", "submit_po", id)).rejects.toThrow(/^po_not_draft$/);

      // Revising a rejected PO returns it to draft; the rejection stays on record.
      await savePo(s, "U-PURCH", {
        id,
        supplier: "SUP-VEG",
        reason: "สมุนไพรสำหรับโปรโมชันต้มยำ (ราคาตามสัญญา)",
        lines: [
          { item: "LEMONGRASS", qty: 3, unit: "kg" },
          { item: "GALANGAL", qty: 2, unit: "kg" },
        ],
      });
      const [revised] = await s.admin(
        (sql) => sql`select status, rejection_reason, submitted_by from purchase_orders where id = ${id}`,
      );
      expect(revised).toEqual({ status: "draft", rejection_reason: "ข่าแพงกว่าตลาด", submitted_by: null });

      expect(await run(s, "U-PURCH", "submit_po", id)).toBe("pending_approval");
      expect(await run(s, "U-APPROVER", "approve_po", id, "ตรวจราคาแล้ว")).toBe("approved");
      expect(await run(s, "U-PURCH", "send_po", id)).toBe("sent");

      expect(await auditOf(s, "PO-2609-006")).toEqual([
        { action: "create", actor: "U-PURCH", reason: null, before: null, after: "draft", site: "CW" },
        {
          action: "submit",
          actor: "U-PURCH",
          reason: "สมุนไพรสำหรับโปรโมชันต้มยำ",
          before: "draft",
          after: "pending_approval",
          site: "CW",
        },
        {
          action: "reject",
          actor: "U-APPROVER",
          reason: "ข่าแพงกว่าตลาด",
          before: "pending_approval",
          after: "rejected",
          site: "CW",
        },
        { action: "update", actor: "U-PURCH", reason: null, before: "rejected", after: "draft", site: "CW" },
        {
          action: "submit",
          actor: "U-PURCH",
          reason: "สมุนไพรสำหรับโปรโมชันต้มยำ (ราคาตามสัญญา)",
          before: "draft",
          after: "pending_approval",
          site: "CW",
        },
        {
          action: "approve",
          actor: "U-APPROVER",
          reason: "ตรวจราคาแล้ว",
          before: "pending_approval",
          after: "approved",
          site: "CW",
        },
        { action: "send", actor: "U-PURCH", reason: null, before: "approved", after: "sent", site: "CW" },
      ]);
    });
  });

  it("05: a new PO line's price starts from supplier_prices; an explicit price overrides it", async () => {
    await scenario(async (s) => {
      const id = await savePo(s, "U-PURCH", {
        supplier: "SUP-DRY",
        lines: [
          { item: "FISH-SAUCE", qty: 2, unit: "ลัง 12 ขวด" },
          { item: "EGG", qty: 10, unit: "แผง", price: 125 },
          { item: "PALM-SUGAR", qty: "1.5", unit: "ถุง 1 กก.", price: null },
        ],
      });
      const lines = await s.admin(
        (sql) => sql`select i.code, l.qty, l.purchase_unit, l.unit_to_base, l.qty_base, l.unit_price_thb, l.amount_thb
                       from purchase_order_lines l join items i on i.id = l.item_id where l.po_id = ${id} order by l.line_no`,
      );
      const price = (item: string) =>
        mock.master.supplier_prices.find((p) => p.supplier === "SUP-DRY" && p.item === item)!.price_thb;
      expect(lines.map((l) => [l.code, Number(l.qty_base), Number(l.unit_price_thb), Number(l.amount_thb)])).toEqual([
        ["FISH-SAUCE", 2 * factor("FISH-SAUCE", "ลัง 12 ขวด"), price("FISH-SAUCE"), 2 * price("FISH-SAUCE")],
        ["EGG", 10 * factor("EGG", "แผง"), 125, 1250],
        ["PALM-SUGAR", 1.5 * factor("PALM-SUGAR", "ถุง 1 กก."), price("PALM-SUGAR"), 1.5 * price("PALM-SUGAR")],
      ]);
      expect(Number(lines[0].qty_base)).toBe(16800);
      expect(Number(lines[1].qty_base)).toBe(300);
    });
  });

  it("05: save_po rejects bad input with a machine code and writes nothing", async () => {
    await scenario(async (s) => {
      const bad = async (opts: Parameters<typeof savePo>[2], code: string) =>
        expect(savePo(s, "U-PURCH", opts), code).rejects.toThrow(new RegExp(`^${code}$`));
      // No supplier price for this item and unit, and none typed.
      await bad({ supplier: "SUP-MEAT", lines: [{ item: "EGG", qty: 1, unit: "แผง" }] }, "price_required");
      await bad({ lines: [{ item: "HOLY-BASIL", qty: 1, unit: "ลัง" }] }, "unknown_unit");
      await bad({ lines: [{ item: "HOLY-BASIL", qty: 0, unit: "kg" }] }, "invalid_input");
      await bad({ lines: [{ item: "HOLY-BASIL", qty: "NaN", unit: "kg" }] }, "invalid_input");
      await bad({ lines: [{ item: "HOLY-BASIL", qty: "abc", unit: "kg" }] }, "invalid_input");
      await bad({ lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg", price: -1 }] }, "invalid_input");
      await bad({ lines: [] }, "po_empty");
      await bad({ reason: " ", lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] }, "reason_required");
      // Suppliers deliver to the central warehouse only (spec §11.3 assumption).
      await s.admin(
        (sql) =>
          sql`insert into user_roles (user_id, role) select id, 'purchasing_manager' from app_users where code = 'U-ADMIN'`,
      );
      await expect(
        savePo(s, "U-ADMIN", { site: "BR-SIAM", lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] }),
      ).rejects.toThrow(/^po_site_not_central$/);
      // A purchaser cannot buy for a site they have no access to.
      await expect(
        savePo(s, "U-PURCH", { site: "BR-SIAM", lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] }),
      ).rejects.toThrow(/^forbidden$/);

      await s.admin((sql) => sql`update suppliers set is_active = false where code = 'SUP-VEG'`);
      await bad({ lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] }, "supplier_inactive");
      await s.admin((sql) => sql`update items set is_active = false where code = 'GARLIC'`);
      await bad({ supplier: "SUP-DRY", lines: [{ item: "GARLIC", qty: 1, unit: "kg", price: 90 }] }, "item_inactive");

      const [counts] = await s.admin(
        (sql) =>
          sql`select (select count(*) from purchase_orders)::int as pos, (select count(*) from purchase_order_lines)::int as lines`,
      );
      expect(counts).toEqual({ pos: 5, lines: mock.documents.purchase_orders.reduce((n, p) => n + p.lines.length, 0) });
    });
  });

  it("§3: only purchasing managers write POs, only approvers decide, others are forbidden", async () => {
    await scenario(async (s) => {
      for (const user of ["U-APPROVER", "U-WH", "U-MGR-SIAM", "U-STAFF-SIAM", "U-EXEC", "U-ADMIN"]) {
        await expect(savePo(s, user, { lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] }), user).rejects.toThrow(
          /^forbidden$/,
        );
        await expect(run(s, user, "submit_po", await poId(s, "PO-2609-003")), user).rejects.toThrow(/^forbidden$/);
      }
      for (const user of ["U-PURCH", "U-WH", "U-MGR-SIAM", "U-STAFF-SIAM", "U-EXEC", "U-ADMIN"]) {
        await expect(run(s, user, "approve_po", await poId(s, "PO-2609-004")), user).rejects.toThrow(/^forbidden$/);
        await expect(run(s, user, "reject_po", await poId(s, "PO-2609-004"), "ไม่อนุมัติ"), user).rejects.toThrow(
          /^forbidden$/,
        );
      }
      await expect(run(s, null as unknown as string, "approve_po", await poId(s, "PO-2609-004"))).rejects.toThrow(
        /permission denied/,
      );
      expect(await statusOf(s, "PO-2609-004")).toBe("pending_approval");
    });
  });

  it("§3: an approver acts only on sites they can access", async () => {
    await scenario(async (s) => {
      // Give the Siam branch manager the approver role; the PO is for the central warehouse.
      await s.admin(
        (sql) =>
          sql`insert into user_roles (user_id, role) select id, 'approver' from app_users where code = 'U-MGR-SIAM'`,
      );
      await expect(run(s, "U-MGR-SIAM", "approve_po", await poId(s, "PO-2609-004"))).rejects.toThrow(/^forbidden$/);
      expect(await statusOf(s, "PO-2609-004")).toBe("pending_approval");
    });
  });

  it("§11.4: nobody approves or rejects a PO they created, edited or submitted; the rule is configurable", async () => {
    await scenario(async (s) => {
      const own = await poId(s, "PO-2609-002"); // created by U-DUAL
      await expect(run(s, "U-DUAL", "reject_po", own, "ขอยกเลิก")).rejects.toThrow(/^self_approval_forbidden$/);
      // U-DUAL may decide on a PO somebody else wrote.
      expect(await run(s, "U-DUAL", "approve_po", await poId(s, "PO-2609-004"))).toBe("approved");

      // U-DUAL edits U-PURCH's draft; U-PURCH submits it; U-DUAL still may not approve it.
      const draft = await poId(s, "PO-2609-003");
      await savePo(s, "U-DUAL", {
        id: draft,
        reason: "สมุนไพรสำหรับสุดสัปดาห์",
        lines: [{ item: "HOLY-BASIL", qty: 6, unit: "kg" }],
      });
      expect(await run(s, "U-PURCH", "submit_po", draft)).toBe("pending_approval");
      await expect(run(s, "U-DUAL", "approve_po", draft)).rejects.toThrow(/^self_approval_forbidden$/);

      // Settings: only an admin changes the rule, with a reason, and it is audited.
      await expect(
        s.as("U-DUAL", (sql) => sql`select public.update_purchasing_settings(false, false, 'ทดสอบ')`),
      ).rejects.toThrow(/^forbidden$/);
      await expect(
        s.as("U-ADMIN", (sql) => sql`select public.update_purchasing_settings(false, false, '')`),
      ).rejects.toThrow(/^reason_required$/);
      await s.as(
        "U-ADMIN",
        (sql) => sql`select public.update_purchasing_settings(false, false, 'ร้านเล็ก มีผู้จัดซื้อคนเดียว')`,
      );
      expect(await run(s, "U-DUAL", "approve_po", own)).toBe("approved");
      const [log] = await s.admin(
        (
          sql,
        ) => sql`select a.reason, a.before->>'separation_of_duties' as before, a.after->>'separation_of_duties' as after
                       from audit_log a where a.entity = 'purchasing_settings'`,
      );
      expect(log).toEqual({ reason: "ร้านเล็ก มีผู้จัดซื้อคนเดียว", before: "true", after: "false" });
    });
  });

  it("§3/S08: POs, lines and prices are readable by purchasing roles within their sites only", async () => {
    await scenario(async (s) => {
      const count = (user: string) =>
        s.as(
          user,
          (sql) => sql`select (select count(*) from purchase_orders)::int as pos,
                              (select count(*) from purchase_order_lines)::int as lines,
                              (select count(*) from supplier_prices)::int as prices,
                              (select count(*) from suppliers)::int as suppliers`,
        );
      const lines = mock.documents.purchase_orders.reduce((n, p) => n + p.lines.length, 0);
      const all = {
        pos: 5,
        lines,
        prices: mock.master.supplier_prices.length,
        suppliers: mock.master.suppliers.length,
      };
      for (const user of ["U-PURCH", "U-APPROVER", "U-DUAL", "U-WH", "U-EXEC", "U-ADMIN"]) {
        expect((await count(user))[0], user).toEqual(all);
      }
      for (const user of ["U-MGR-SIAM", "U-STAFF-SIAM", "U-MGR-ARI"]) {
        expect((await count(user))[0], user).toEqual({ pos: 0, lines: 0, prices: 0, suppliers: all.suppliers });
      }
      for (const table of ["suppliers", "supplier_prices", "purchase_orders", "purchase_order_lines"]) {
        await expect(
          s.as(null, (sql) => sql`select 1 from ${sql("public." + table)}`),
          table,
        ).rejects.toThrow(/permission denied/);
      }
    });
  });

  it("05: po_actor_names gives purchasing roles the names on their visible POs, and nobody else any", async () => {
    await scenario(async (s) => {
      const names = (user: string) =>
        s.as(user, (sql) => sql<{ name_th: string }[]>`select name_th from public.po_actor_names() order by name_th`);
      const expected = ["U-PURCH", "U-DUAL", "U-APPROVER"]
        .map((c) => mock.master.users.find((u) => u.code === c)!.name_th)
        .sort((a, b) => (a < b ? -1 : 1));
      expect((await names("U-APPROVER")).map((r) => r.name_th)).toEqual(expected);
      expect((await names("U-WH")).map((r) => r.name_th)).toEqual(expected);
      expect(await names("U-MGR-SIAM")).toEqual([]);
      expect(await names("U-STAFF-SIAM")).toEqual([]);
    });
  });

  it("05: tables cannot be written directly, only through the command functions", async () => {
    await scenario(async (s) => {
      await expect(
        s.as("U-APPROVER", (sql) => sql`update purchase_orders set status = 'approved' where code = 'PO-2609-004'`),
      ).rejects.toThrow(/permission denied/);
      await expect(s.as("U-PURCH", (sql) => sql`update purchase_order_lines set unit_price_thb = 1`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        s.as("U-PURCH", (sql) => sql`insert into suppliers (code, name_th) values ('SUP-X', 'x')`),
      ).rejects.toThrow(/permission denied/);
      await expect(s.as("U-PURCH", (sql) => sql`delete from supplier_prices`)).rejects.toThrow(/permission denied/);
    });
  });

  it("05: supplier and price commands — create, update, upsert price, delete price, all audited", async () => {
    await scenario(async (s) => {
      const [{ id }] = await s.as(
        "U-PURCH",
        (sql) => sql`select public.save_supplier(null, 'sup-fruit', 'สวนผลไม้ทดสอบ', 'line: @fruit', 2) as id`,
      );
      await expect(
        s.as("U-PURCH", (sql) => sql`select public.save_supplier(null, 'SUP-FRUIT', 'ซ้ำ', null, 1)`),
      ).rejects.toThrow(/^duplicate_code$/);
      await s.as(
        "U-ADMIN",
        (sql) =>
          sql`select public.save_supplier(${id}::uuid, 'ignored', 'สวนผลไม้ทดสอบ จำกัด', null, 3, true, 'เปลี่ยนชื่อบริษัท')`,
      );
      const [sup] = await s.admin(
        (sql) => sql`select code, name_th, contact, lead_time_days from suppliers where id = ${id}`,
      );
      expect(sup).toEqual({ code: "SUP-FRUIT", name_th: "สวนผลไม้ทดสอบ จำกัด", contact: null, lead_time_days: 3 });

      const lime = await s.idOf("items", "LIME");
      const [{ pid }] = await s.as(
        "U-PURCH",
        (sql) => sql`select public.save_supplier_price(${id}::uuid, ${lime}::uuid, 'ถุง 100 ลูก', 240, 1) as pid`,
      );
      const [{ pid: again }] = await s.as(
        "U-PURCH",
        (sql) =>
          sql`select public.save_supplier_price(${id}::uuid, ${lime}::uuid, 'ถุง 100 ลูก', 230, 2, 'ต่อราคาได้') as pid`,
      );
      expect(again).toBe(pid);
      const [price] = await s.admin(
        (sql) => sql`select price_thb, min_order_qty from supplier_prices where id = ${pid}`,
      );
      expect([Number(price.price_thb), Number(price.min_order_qty)]).toEqual([230, 2]);
      await expect(
        s.as("U-PURCH", (sql) => sql`select public.save_supplier_price(${id}::uuid, ${lime}::uuid, 'kg', 50)`),
      ).rejects.toThrow(/^unknown_unit$/);
      await expect(
        s.as("U-PURCH", (sql) => sql`select public.save_supplier_price(${id}::uuid, ${lime}::uuid, 'pc', -1)`),
      ).rejects.toThrow(/^invalid_input$/);
      await expect(
        s.as("U-WH", (sql) => sql`select public.save_supplier_price(${id}::uuid, ${lime}::uuid, 'pc', 3)`),
      ).rejects.toThrow(/^forbidden$/);
      await expect(
        s.as("U-APPROVER", (sql) => sql`select public.save_supplier(null, 'SUP-Y', 'y', null, 1)`),
      ).rejects.toThrow(/^forbidden$/);

      await s.as("U-PURCH", (sql) => sql`select public.delete_supplier_price(${pid}::uuid, 'เลิกขายมะนาว')`);
      await expect(s.as("U-PURCH", (sql) => sql`select public.delete_supplier_price(${pid}::uuid)`)).rejects.toThrow(
        /^not_found$/,
      );

      const log = await s.admin(
        (sql) => sql`select a.action, u.code as actor, a.reason, jsonb_array_length(a.after->'prices') as prices
                       from audit_log a join app_users u on u.id = a.actor_id
                      where a.entity = 'supplier' and a.entity_id = 'SUP-FRUIT' order by a.id`,
      );
      expect(log).toEqual([
        { action: "create", actor: "U-PURCH", reason: null, prices: 0 },
        { action: "update", actor: "U-ADMIN", reason: "เปลี่ยนชื่อบริษัท", prices: 0 },
        { action: "save_price", actor: "U-PURCH", reason: null, prices: 1 },
        { action: "save_price", actor: "U-PURCH", reason: "ต่อราคาได้", prices: 1 },
        { action: "delete_price", actor: "U-PURCH", reason: "เลิกขายมะนาว", prices: 0 },
      ]);
    });
  });

  it("05: PO codes number per Bangkok month", async () => {
    await scenario(
      async (s) => {
        const id = await savePo(s, "U-PURCH", { lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] });
        const second = await savePo(s, "U-PURCH", { lines: [{ item: "HOLY-BASIL", qty: 1, unit: "kg" }] });
        const rows = await s.admin(
          (sql) => sql`select code from purchase_orders where id in (${id}, ${second}) order by code`,
        );
        // 2026-09-30 17:30 UTC is already 1 October in Bangkok.
        expect(rows.map((r) => r.code)).toEqual(["PO-2610-001", "PO-2610-002"]);
      },
      { now: "2026-09-30T17:30:00Z" },
    );
  });
});
