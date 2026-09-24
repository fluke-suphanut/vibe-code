"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { BASE_UNIT_LABEL, formatQty, formatTHB } from "@/lib/format";
import { toBase, type BaseUnit } from "@/lib/units";
import { savePurchaseOrder, type ActionState } from "./actions";

export type FormItem = {
  id: string;
  code: string;
  name_th: string;
  base_unit: BaseUnit;
  units: { unit: string; to_base: number }[];
};
export type FormSupplier = { id: string; code: string; name_th: string };
export type FormPrice = {
  supplier_id: string;
  item_id: string;
  purchase_unit: string;
  price_thb: number;
  min_order_qty: number;
};
export type FormSite = { id: string; name_th: string };
export type FormPo = {
  id: string;
  code: string;
  site_id: string;
  supplier_id: string;
  reason: string;
  expected_on: string | null;
  lines: { item_id: string; qty: number; purchase_unit: string; unit_price_thb: number; note: string | null }[];
};

type Line = { key: number; itemId: string; qty: string; unit: string; price: string; auto: boolean };

let nextKey = 1;
const emptyLine = (): Line => ({ key: nextKey++, itemId: "", qty: "", unit: "", price: "", auto: true });

/** Safe numeric parse for previews; NaN for anything that is not a plain number. */
const parse = (value: string) =>
  /^\s*\d*(\.\d+)?\s*$/.test(value) && value.trim() !== "" ? Number(value) : Number.NaN;

export function PoForm({
  items,
  suppliers,
  prices,
  sites,
  po,
}: {
  items: FormItem[];
  suppliers: FormSupplier[];
  prices: FormPrice[];
  sites: FormSite[];
  po?: FormPo;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(savePurchaseOrder, {});
  const [supplierId, setSupplierId] = useState(po?.supplier_id ?? "");
  const [lines, setLines] = useState<Line[]>(() =>
    po?.lines.length
      ? po.lines.map((l) => ({
          key: nextKey++,
          itemId: l.item_id,
          qty: String(l.qty),
          unit: l.purchase_unit,
          price: String(l.unit_price_thb),
          auto: false,
        }))
      : [emptyLine()],
  );

  const itemById = new Map(items.map((i) => [i.id, i]));
  const listPrice = (supplier: string, itemId: string, unit: string) =>
    prices.find((p) => p.supplier_id === supplier && p.item_id === itemId && p.purchase_unit === unit);
  const supplierItems = new Set(prices.filter((p) => p.supplier_id === supplierId).map((p) => p.item_id));

  const update = (key: number, patch: (l: Line) => Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch(l) } : l)));

  const chooseItem = (key: number, itemId: string) =>
    update(key, () => {
      const item = itemById.get(itemId);
      const offered = prices.find((p) => p.supplier_id === supplierId && p.item_id === itemId);
      const unit = offered?.purchase_unit ?? item?.units[0]?.unit ?? item?.base_unit ?? "";
      return { itemId, unit, price: offered ? String(offered.price_thb) : "", auto: true };
    });

  const chooseUnit = (key: number, unit: string) =>
    update(key, (l) => {
      if (!l.auto) return { unit };
      const p = listPrice(supplierId, l.itemId, unit);
      return { unit, price: p ? String(p.price_thb) : "" };
    });

  const chooseSupplier = (id: string) => {
    setSupplierId(id);
    setLines((ls) =>
      ls.map((l) => {
        if (!l.auto || !l.itemId) return l;
        const p = listPrice(id, l.itemId, l.unit);
        return { ...l, price: p ? String(p.price_thb) : "" };
      }),
    );
  };

  const total = lines.reduce((sum, l) => {
    const amount = parse(l.qty) * parse(l.price);
    return Number.isFinite(amount) ? sum + amount : sum;
  }, 0);

  const payload = JSON.stringify(
    lines
      .filter((l) => l.itemId)
      .map((l) => ({
        item_id: l.itemId,
        qty: l.qty,
        purchase_unit: l.unit,
        unit_price_thb: l.price === "" ? null : l.price,
      })),
  );

  return (
    <form action={action} className="space-y-10" aria-label={po ? `แก้ไข ${po.code}` : "สร้างใบสั่งซื้อ"}>
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      {po && <input type="hidden" name="id" value={po.id} />}
      <input type="hidden" name="lines" value={payload} />

      <div className="grid gap-6 md:grid-cols-2">
        <Field label="ผู้ขาย">
          <Select name="supplier_id" required value={supplierId} onChange={(e) => chooseSupplier(e.target.value)}>
            <option value="" disabled>
              เลือกผู้ขาย
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_th} ({s.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="รับที่">
          <Select name="site_id" required defaultValue={po?.site_id ?? sites[0]?.id}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_th}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="เหตุผลการสั่งซื้อ" hint="ผู้อนุมัติเห็นเหตุผลนี้ เช่น ต่ำกว่าจุดสั่งซื้อ หรือเตรียมโปรโมชัน">
          <Textarea name="reason" required rows={3} defaultValue={po?.reason} />
        </Field>
        <Field label="วันที่ต้องการรับ (ถ้ามี)">
          <Input name="expected_on" type="date" defaultValue={po?.expected_on ?? ""} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 font-display text-subheading">รายการสั่งซื้อ</legend>
        <p className="mb-6 text-table">
          ราคาเริ่มจากราคาตกลงของผู้ขายสำหรับวัตถุดิบและหน่วยซื้อนั้น แก้ได้ถ้าราคาจริงต่างไป
        </p>
        <ol className="space-y-4">
          {lines.map((l, index) => {
            const item = itemById.get(l.itemId);
            const qty = parse(l.qty);
            const price = parse(l.price);
            const list = item ? listPrice(supplierId, item.id, l.unit) : undefined;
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
              <li key={l.key} className="bg-linen-card p-4 md:p-6" data-testid={`po-line-${n}`}>
                <div className="grid gap-4 md:grid-cols-2 md:items-start lg:grid-cols-[2fr_1fr_1.5fr_1fr]">
                  <Field label={`วัตถุดิบ รายการที่ ${n}`}>
                    <Select value={l.itemId} onChange={(e) => chooseItem(l.key, e.target.value)} required>
                      <option value="" disabled>
                        เลือกวัตถุดิบ
                      </option>
                      {supplierItems.size > 0 && (
                        <optgroup label="ผู้ขายนี้มีราคาตกลง">
                          {items
                            .filter((i) => supplierItems.has(i.id))
                            .map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.name_th} ({i.code})
                              </option>
                            ))}
                        </optgroup>
                      )}
                      <optgroup label={supplierItems.size > 0 ? "วัตถุดิบอื่น" : "วัตถุดิบ"}>
                        {items
                          .filter((i) => !supplierItems.has(i.id))
                          .map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name_th} ({i.code})
                            </option>
                          ))}
                      </optgroup>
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
                      onChange={(e) => update(l.key, () => ({ qty: e.target.value }))}
                      className="text-right text-table tabular-nums"
                    />
                  </Field>
                  <Field
                    label={`หน่วยซื้อ รายการที่ ${n}`}
                    hint={
                      list && Number.isFinite(qty) && qty < list.min_order_qty ? (
                        <span className="bg-buttery-highlight px-1">
                          ต่ำกว่าขั้นต่ำของผู้ขาย {formatQty(list.min_order_qty, l.unit)}
                        </span>
                      ) : undefined
                    }
                  >
                    <Select
                      value={l.unit}
                      onChange={(e) => chooseUnit(l.key, e.target.value)}
                      required
                      disabled={!item}
                    >
                      {item?.units.map((u) => (
                        <option key={u.unit} value={u.unit}>
                          {u.unit} ({formatQty(u.to_base, item.base_unit)})
                        </option>
                      ))}
                      {item && <option value={item.base_unit}>{BASE_UNIT_LABEL[item.base_unit]} (หน่วยฐาน)</option>}
                    </Select>
                  </Field>
                  <Field
                    label={`ราคาต่อหน่วยซื้อ (บาท) รายการที่ ${n}`}
                    hint={
                      list ? (
                        <span data-testid="line-list-price">ราคาตกลง {formatTHB(list.price_thb)}</span>
                      ) : item ? (
                        "ไม่มีราคาตกลง กรุณาระบุ"
                      ) : undefined
                    }
                  >
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      required
                      value={l.price}
                      onChange={(e) => update(l.key, () => ({ price: e.target.value, auto: false }))}
                      className="text-right text-table tabular-nums"
                    />
                  </Field>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-table tabular-nums" data-testid="line-amount">
                    จำนวนเงิน{" "}
                    <span className="font-medium">{Number.isFinite(qty * price) ? formatTHB(qty * price) : "—"}</span>
                  </p>
                  {lines.length > 1 && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      ลบรายการที่ {n}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <Button type="button" variant="secondary" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
            เพิ่มรายการ
          </Button>
          <p className="text-subheading tabular-nums" data-testid="po-total">
            ยอดรวม {formatTHB(total)}
          </p>
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-4">
        <Button type="submit" name="intent" value="submit" disabled={pending}>
          {pending ? "กำลังบันทึก…" : "บันทึกและส่งอนุมัติ"}
        </Button>
        <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>
          บันทึกร่าง
        </Button>
      </div>
    </form>
  );
}
