"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { BASE_UNIT_LABEL, formatQty } from "@/lib/format";
import { toBase, UnitError } from "@/lib/units";
import {
  createRecipe,
  createRecipeVersion,
  deleteRecipeOption,
  saveRecipeOption,
  updateRecipeVersion,
  type ActionState,
} from "./actions";
import { ADJUSTMENT_TYPE_LABEL, type AdjustmentType } from "./labels";
import type { PickerItem } from "./queries";

function Messages({ state }: { state: ActionState }) {
  if (state.error) return <Notice tone="critical">{state.error}</Notice>;
  if (state.ok) return <Notice>{state.ok}</Notice>;
  return null;
}

const numericInput = "text-right text-table tabular-nums";

function UnitSelect({
  item,
  value,
  onChange,
  label,
}: {
  item: PickerItem | undefined;
  value: string;
  onChange: (unit: string) => void;
  label: string;
}) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} disabled={!item}>
      {item && <option value={item.base_unit}>{BASE_UNIT_LABEL[item.base_unit]}</option>}
      {item?.units.map((u) => (
        <option key={u.unit} value={u.unit}>
          {u.unit}
        </option>
      ))}
    </Select>
  );
}

/** "= 160 ก." preview using the same conversion rule as the database. */
function BasePreview({ item, qty, unit }: { item: PickerItem | undefined; qty: string; unit: string }) {
  if (!item || qty.trim() === "") return <span className="text-table">&nbsp;</span>;
  let result: string | null = null;
  let failure = "จำนวนไม่ถูกต้อง";
  try {
    result = formatQty(toBase(item, qty, unit), item.base_unit);
  } catch (e) {
    if (e instanceof UnitError) failure = "หน่วยนี้แปลงไม่ได้";
  }
  return result ? (
    <span className="text-table tabular-nums" data-testid="base-preview">
      = {result}
    </span>
  ) : (
    <span className="text-table text-vintage-burgundy">{failure}</span>
  );
}

function ItemSelect({
  items,
  value,
  onChange,
  label,
}: {
  items: PickerItem[];
  value: string;
  onChange: (code: string) => void;
  label: string;
}) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">เลือกวัตถุดิบ</option>
      {items.map((i) => (
        <option key={i.code} value={i.code}>
          {i.name_th} ({i.code})
        </option>
      ))}
    </Select>
  );
}

export type IngredientRow = { item: string; qty: string; unit: string };

/** Ingredient rows (item, qty per dish, usage unit), sent as JSON in the `ingredients` field. */
function IngredientEditor({ items, initial }: { items: PickerItem[]; initial: IngredientRow[] }) {
  const [rows, setRows] = useState<IngredientRow[]>(initial.length ? initial : [{ item: "", qty: "", unit: "" }]);
  const byCode = new Map(items.map((i) => [i.code, i]));
  const set = (n: number, patch: Partial<IngredientRow>) =>
    setRows((rs) => rs.map((r, i) => (i === n ? { ...r, ...patch } : r)));

  return (
    <fieldset>
      <legend className="mb-4 font-medium">ส่วนผสมต่อ 1 จาน</legend>
      <input type="hidden" name="ingredients" value={JSON.stringify(rows)} />
      <ol className="space-y-4" aria-label="ส่วนผสม">
        {rows.map((r, n) => {
          const item = byCode.get(r.item);
          return (
            <li
              key={n}
              className="grid gap-3 border-b border-hairline-mist pb-4 md:grid-cols-[minmax(0,1fr)_7rem_9rem_auto] md:items-start"
              data-testid={`ingredient-row-${n + 1}`}
            >
              <ItemSelect
                items={items}
                value={r.item}
                label={`วัตถุดิบ แถวที่ ${n + 1}`}
                onChange={(code) => set(n, { item: code, unit: byCode.get(code)?.base_unit ?? "" })}
              />
              <div>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={r.qty}
                  onChange={(e) => set(n, { qty: e.target.value })}
                  aria-label={`ปริมาณ แถวที่ ${n + 1}`}
                  className={numericInput}
                />
                <BasePreview item={item} qty={r.qty} unit={r.unit} />
              </div>
              <UnitSelect item={item} value={r.unit} onChange={(unit) => set(n, { unit })} label={`หน่วย แถวที่ ${n + 1}`} />
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRows((rs) => rs.filter((_, i) => i !== n))}
                disabled={rows.length === 1}
              >
                ลบแถว
              </Button>
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="secondary"
        className="mt-4"
        onClick={() => setRows((rs) => [...rs, { item: "", qty: "", unit: "" }])}
      >
        เพิ่มส่วนผสม
      </Button>
    </fieldset>
  );
}

export function NewRecipeForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createRecipe, {});
  return (
    <form action={action} className="space-y-6" aria-label="เพิ่มสูตร">
      <Messages state={state} />
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="รหัสสูตร" hint="ตัวอักษรอังกฤษ ตัวเลข และขีด เช่น R-KAPRAO">
          <Input name="code" required pattern="[A-Za-z0-9][A-Za-z0-9\-]*" autoCapitalize="characters" />
        </Field>
        <Field label="ชื่อสูตร">
          <Input name="name_th" required />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "เพิ่มสูตร"}
      </Button>
    </form>
  );
}

/** Create a new version (no `versionId`) or edit a version that has not started yet. */
export function VersionForm({
  recipeId,
  versionId,
  items,
  initial,
  effectiveFrom,
  minEffectiveFrom,
  changeReason,
  reasonRequired,
  label,
}: {
  recipeId: string;
  versionId?: string;
  items: PickerItem[];
  initial: IngredientRow[];
  /** datetime-local value in Bangkok time. */
  effectiveFrom: string;
  minEffectiveFrom: string;
  changeReason?: string;
  reasonRequired: boolean;
  label: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    versionId ? updateRecipeVersion : createRecipeVersion,
    {},
  );
  return (
    <form action={action} className="space-y-6" aria-label={label}>
      <Messages state={state} />
      <input type="hidden" name="recipe_id" value={recipeId} />
      {versionId && <input type="hidden" name="version_id" value={versionId} />}
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="วันเวลาเริ่มใช้ (เวลาไทย)" hint="ขายก่อนเวลานี้ยังใช้เวอร์ชันเดิม แม้ POS ส่งมาทีหลัง">
          <Input
            name="effective_from"
            type="datetime-local"
            required
            defaultValue={effectiveFrom}
            min={minEffectiveFrom}
          />
        </Field>
        <Field label={reasonRequired ? "เหตุผลการเปลี่ยนสูตร" : "เหตุผลการเปลี่ยนสูตร (ถ้ามี)"} hint="บันทึกในประวัติสูตร">
          <Input name="change_reason" required={reasonRequired} defaultValue={changeReason} />
        </Field>
      </div>
      {/* Remount the rows after a save so they show the saved (revalidated) ingredients. */}
      <IngredientEditor key={`${state.savedAt ?? 0}:${JSON.stringify(initial)}`} items={items} initial={initial} />
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : label}
      </Button>
    </form>
  );
}

export type AdjustmentRow = { type: AdjustmentType; item: string; to: string; qty: string; unit: string };

function AdjustmentEditor({ items, initial }: { items: PickerItem[]; initial: AdjustmentRow[] }) {
  const empty: AdjustmentRow = { type: "add", item: "", to: "", qty: "", unit: "" };
  const [rows, setRows] = useState<AdjustmentRow[]>(initial.length ? initial : [empty]);
  const byCode = new Map(items.map((i) => [i.code, i]));
  const set = (n: number, patch: Partial<AdjustmentRow>) =>
    setRows((rs) => rs.map((r, i) => (i === n ? { ...r, ...patch } : r)));

  return (
    <fieldset>
      <legend className="mb-4 font-medium">การปรับส่วนผสม (ทำตามลำดับ)</legend>
      <input type="hidden" name="adjustments" value={JSON.stringify(rows)} />
      <ol className="space-y-4" aria-label="การปรับส่วนผสม">
        {rows.map((r, n) => {
          const item = byCode.get(r.item);
          return (
            <li
              key={n}
              className="grid gap-3 border-b border-hairline-mist pb-4 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start"
              data-testid={`adjustment-row-${n + 1}`}
            >
              <Select
                value={r.type}
                onChange={(e) => set(n, { type: e.target.value as AdjustmentType })}
                aria-label={`การปรับ แถวที่ ${n + 1}`}
              >
                {(Object.keys(ADJUSTMENT_TYPE_LABEL) as AdjustmentType[]).map((t) => (
                  <option key={t} value={t}>
                    {ADJUSTMENT_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
              <ItemSelect
                items={items}
                value={r.item}
                label={`วัตถุดิบที่ปรับ แถวที่ ${n + 1}`}
                onChange={(code) => set(n, { item: code, unit: byCode.get(code)?.base_unit ?? "" })}
              />
              {r.type === "add" ? (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                  <div>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={r.qty}
                      onChange={(e) => set(n, { qty: e.target.value })}
                      aria-label={`ปริมาณที่เพิ่ม แถวที่ ${n + 1}`}
                      className={numericInput}
                    />
                    <BasePreview item={item} qty={r.qty} unit={r.unit} />
                  </div>
                  <UnitSelect
                    item={item}
                    value={r.unit}
                    onChange={(unit) => set(n, { unit })}
                    label={`หน่วยที่เพิ่ม แถวที่ ${n + 1}`}
                  />
                </div>
              ) : r.type === "replace" ? (
                <ItemSelect
                  items={items}
                  value={r.to}
                  label={`เปลี่ยนเป็น แถวที่ ${n + 1}`}
                  onChange={(code) => set(n, { to: code })}
                />
              ) : (
                <span className="self-center text-table">ไม่ตัดวัตถุดิบนี้</span>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRows((rs) => rs.filter((_, i) => i !== n))}
                disabled={rows.length === 1}
              >
                ลบแถว
              </Button>
            </li>
          );
        })}
      </ol>
      <Button type="button" variant="secondary" className="mt-4" onClick={() => setRows((rs) => [...rs, empty])}>
        เพิ่มการปรับ
      </Button>
    </fieldset>
  );
}

export function OptionForm({
  recipeId,
  items,
  option,
}: {
  recipeId: string;
  items: PickerItem[];
  option?: { pos_option_code: string; name_th: string; price_thb: number; adjustments: AdjustmentRow[] };
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveRecipeOption, {});
  return (
    <form
      action={action}
      className="space-y-6"
      aria-label={option ? `แก้ไขตัวเลือก ${option.pos_option_code}` : "เพิ่มตัวเลือก"}
    >
      <Messages state={state} />
      <input type="hidden" name="recipe_id" value={recipeId} />
      <div className="grid gap-6 md:grid-cols-3">
        {option ? (
          <input type="hidden" name="pos_option_code" value={option.pos_option_code} />
        ) : (
          <Field label="รหัสตัวเลือก POS" hint="ตรงกับที่ POS ส่งมา เช่น OPT-EGG">
            <Input name="pos_option_code" required />
          </Field>
        )}
        <Field label="ชื่อตัวเลือก">
          <Input name="name_th" required defaultValue={option?.name_th} />
        </Field>
        <Field label="ราคาเพิ่ม (บาท)">
          <Input
            name="price_thb"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            defaultValue={option?.price_thb ?? 0}
            className={numericInput}
          />
        </Field>
      </div>
      <AdjustmentEditor
        key={`${state.savedAt ?? 0}:${JSON.stringify(option?.adjustments ?? [])}`}
        items={items}
        initial={option?.adjustments ?? []}
      />
      {option && (
        <Field label="เหตุผลการแก้ไข" hint="ตัวเลือกไม่มีเวอร์ชัน การแก้ไขมีผลกับยอดขายถัดไปทันที บันทึกในประวัติ">
          <Input name="reason" required />
        </Field>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : option ? "บันทึกตัวเลือก" : "เพิ่มตัวเลือก"}
      </Button>
    </form>
  );
}

export function DeleteOptionButton({ recipeId, optionId, code }: { recipeId: string; optionId: string; code: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(deleteRecipeOption, {});
  return (
    <form action={action} className="space-y-4" aria-label={`ลบตัวเลือก ${code}`}>
      <Messages state={state} />
      <input type="hidden" name="recipe_id" value={recipeId} />
      <input type="hidden" name="option_id" value={optionId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <Field label={`เหตุผลที่ลบ ${code}`}>
            <Input name="reason" required />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          ลบตัวเลือก {code}
        </Button>
      </div>
    </form>
  );
}
