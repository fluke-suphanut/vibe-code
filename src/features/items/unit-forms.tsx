"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { errorMessage } from "@/lib/errors";
import { BASE_UNIT_LABEL, formatQty } from "@/lib/format";
import { describeConversion, toBase, UnitError, type BaseUnit, type ItemUnits } from "@/lib/units";
import { deleteItemUnit, saveItemUnit, type ActionState } from "./actions";

type Unit = { id: string; unit: string; to_base: number };

function Messages({ states }: { states: ActionState[] }) {
  const error = states.find((s) => s.error)?.error;
  const ok = states.find((s) => s.ok)?.ok;
  if (error) return <Notice tone="critical">{error}</Notice>;
  if (ok) return <Notice>{ok}</Notice>;
  return null;
}

/** One unit conversion, with factor edit and delete for admins. */
export function UnitRow({
  itemId,
  baseUnit,
  unit,
  canEdit,
}: {
  itemId: string;
  baseUnit: BaseUnit;
  unit: Unit;
  canEdit: boolean;
}) {
  const [saved, save, saving] = useActionState<ActionState, FormData>(saveItemUnit, {});
  const [deleted, remove, deleting] = useActionState<ActionState, FormData>(deleteItemUnit, {});

  return (
    <li className="border-b border-hairline-mist py-4" data-testid={`unit-${unit.unit}`}>
      <p className="text-table tabular-nums">
        <span className="font-medium">{describeConversion(unit.unit, unit.to_base, baseUnit)}</span>
      </p>
      {canEdit && (
        <form action={save} className="mt-3 flex flex-wrap items-end gap-3">
          <input type="hidden" name="item_id" value={itemId} />
          <input type="hidden" name="unit" value={unit.unit} />
          <label className="flex items-center gap-3">
            <span className="shrink-0">1 {unit.unit} =</span>
            <Input
              name="to_base"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              required
              defaultValue={unit.to_base}
              aria-label={`อัตราแปลงของ ${unit.unit}`}
              className="w-36 text-right text-table tabular-nums"
            />
            <span className="shrink-0 font-medium">{BASE_UNIT_LABEL[baseUnit]}</span>
          </label>
          <Button type="submit" variant="secondary" disabled={saving || deleting}>
            บันทึก
          </Button>
          <Button type="submit" variant="secondary" formAction={remove} disabled={saving || deleting}>
            ลบ {unit.unit}
          </Button>
        </form>
      )}
      <div className="mt-3 empty:hidden">
        <Messages states={[deleted, saved]} />
      </div>
    </li>
  );
}

export function AddUnitForm({ itemId, baseUnit }: { itemId: string; baseUnit: BaseUnit }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveItemUnit, {});
  return (
    <form action={action} className="space-y-6" aria-label="เพิ่มหน่วยแปลง">
      <Messages states={[state]} />
      <input type="hidden" name="item_id" value={itemId} />
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="ชื่อหน่วย" hint="เช่น ลัง 12 ขวด, แผง, กระสอบ 15 กก.">
          <Input name="unit" required />
        </Field>
        <Field label={`จำนวนหน่วยฐานต่อ 1 หน่วยนี้`}>
          <span className="flex items-center gap-3">
            <Input
              name="to_base"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              required
              className="text-right text-table tabular-nums"
            />
            <span className="shrink-0 font-medium">{BASE_UNIT_LABEL[baseUnit]}</span>
          </span>
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "เพิ่มหน่วยแปลง"}
      </Button>
    </form>
  );
}

/** Try a conversion with the same rule the database uses (src/lib/units.ts mirrors SQL to_base). */
export function ConversionPreview({ item }: { item: ItemUnits }) {
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState(item.units[0]?.unit ?? item.base_unit);
  let result: string;
  let failed = false;
  try {
    result = qty.trim() === "" ? "—" : formatQty(toBase(item, qty, unit), item.base_unit);
  } catch (e) {
    failed = true;
    result = e instanceof UnitError ? errorMessage(e) : errorMessage({ message: "invalid_input" });
  }
  return (
    <div className="grid gap-6 md:grid-cols-3 md:items-end">
      <Field label="จำนวน">
        <Input
          type="number"
          inputMode="decimal"
          step="any"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="text-right text-table tabular-nums"
        />
      </Field>
      <Field label="หน่วย">
        <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
          {item.units.map((u) => (
            <option key={u.unit} value={u.unit}>
              {u.unit}
            </option>
          ))}
          <option value={item.base_unit}>{BASE_UNIT_LABEL[item.base_unit]} (หน่วยฐาน)</option>
        </Select>
      </Field>
      <p
        className={failed ? "border-l-2 border-vintage-burgundy pl-2 text-vintage-burgundy" : "text-subheading"}
        data-testid="conversion-result"
        aria-live="polite"
      >
        {failed ? result : `= ${result}`}
      </p>
    </div>
  );
}
