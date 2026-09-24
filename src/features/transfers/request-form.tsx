"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { BASE_UNIT_LABEL, formatQty } from "@/lib/format";
import { toBase } from "@/lib/units";
import { submitRequest, type ActionState } from "./actions";
import type { FormItem } from "./queries";

type Line = { key: number; itemId: string; qty: string; unit: string };

let nextKey = 1;
const emptyLine = (): Line => ({ key: nextKey++, itemId: "", qty: "", unit: "" });

const parse = (value: string) =>
  /^\s*\d*(\.\d+)?\s*$/.test(value) && value.trim() !== "" ? Number(value) : Number.NaN;

/** A branch manager's replenishment request: items in any of their units, converted on submit. */
export function RequestForm({
  items,
  sites,
  idempotencyKey,
  today,
}: {
  items: FormItem[];
  sites: { id: string; name_th: string }[];
  idempotencyKey: string;
  today: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(submitRequest, {});
  const [lines, setLines] = useState<Line[]>(() => [emptyLine()]);
  // Controlled, so a rejected submit keeps what was typed (React resets uncontrolled fields).
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [neededOn, setNeededOn] = useState("");
  const [note, setNote] = useState("");
  const itemById = new Map(items.map((i) => [i.id, i]));
  const chosen = new Set(lines.map((l) => l.itemId));

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const payload = JSON.stringify(
    lines.filter((l) => l.itemId).map((l) => ({ item_id: l.itemId, qty: l.qty, unit: l.unit })),
  );

  return (
    <form action={action} className="space-y-10" aria-label="สร้างคำขอเติม">
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      <input type="hidden" name="lines" value={payload} />
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />

      <div className="grid gap-6 md:grid-cols-2">
        <Field label="สาขาที่ขอ">
          <Select name="site_id" required value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_th}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="ต้องการภายในวันที่ (ถ้ามี)">
          <Input name="needed_on" type="date" min={today} value={neededOn} onChange={(e) => setNeededOn(e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="หมายเหตุถึงคลังกลาง (ถ้ามี)">
            <Textarea name="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 font-display text-subheading">รายการที่ขอ</legend>
        <p className="mb-6 text-table">เลือกหน่วยที่สะดวก ระบบแปลงเป็นหน่วยฐานให้เมื่อส่งคำขอ</p>
        <ol className="space-y-4">
          {lines.map((l, index) => {
            const item = itemById.get(l.itemId);
            const qty = parse(l.qty);
            let base = "";
            if (item && Number.isFinite(qty) && l.unit) {
              try {
                base = `= ${formatQty(toBase(item, qty, l.unit), item.base_unit)}`;
              } catch {
                base = errorMessage({ message: "unknown_unit" });
              }
            }
            const n = index + 1;
            return (
              <li key={l.key} className="bg-linen-card p-4 md:p-6" data-testid={`request-line-${n}`}>
                <div className="grid gap-4 md:grid-cols-2 md:items-start lg:grid-cols-[2fr_1fr_1.5fr]">
                  <Field label={`วัตถุดิบ รายการที่ ${n}`}>
                    <Select
                      value={l.itemId}
                      required
                      onChange={(e) => {
                        const next = itemById.get(e.target.value);
                        update(l.key, { itemId: e.target.value, unit: next?.units[0]?.unit ?? next?.base_unit ?? "" });
                      }}
                    >
                      <option value="" disabled>
                        เลือกวัตถุดิบ
                      </option>
                      {items
                        .filter((i) => i.id === l.itemId || !chosen.has(i.id))
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name_th} ({i.code})
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <Field label={`จำนวน รายการที่ ${n}`} hint={<span data-testid="line-base">{base}</span>}>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      required
                      value={l.qty}
                      onChange={(e) => update(l.key, { qty: e.target.value })}
                      className="text-right text-table tabular-nums"
                    />
                  </Field>
                  <Field label={`หน่วย รายการที่ ${n}`}>
                    <Select
                      value={l.unit}
                      required
                      disabled={!item}
                      onChange={(e) => update(l.key, { unit: e.target.value })}
                    >
                      {item?.units.map((u) => (
                        <option key={u.unit} value={u.unit}>
                          {u.unit} ({formatQty(u.to_base, item.base_unit)})
                        </option>
                      ))}
                      {item && <option value={item.base_unit}>{BASE_UNIT_LABEL[item.base_unit]} (หน่วยฐาน)</option>}
                    </Select>
                  </Field>
                </div>
                {lines.length > 1 && (
                  <div className="mt-4">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      ลบรายการที่ {n}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="mt-6">
          <Button type="button" variant="secondary" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
            เพิ่มรายการ
          </Button>
        </div>
      </fieldset>

      <Button type="submit" disabled={pending}>
        {pending ? "กำลังส่ง…" : "ส่งคำขอเติม"}
      </Button>
    </form>
  );
}
