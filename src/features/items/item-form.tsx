"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import type { Tables } from "@/lib/db/types";
import { BASE_UNIT_LABEL } from "@/lib/format";
import { BASE_UNITS, type BaseUnit } from "@/lib/units";
import { createItem, updateItem, type ActionState } from "./actions";
import { baseUnitLabel, LOT_POLICIES, LOT_POLICY_LABEL, STORAGE_LABEL, STORAGE_TYPES } from "./labels";

/** Numeric input with its unit shown beside it, so nobody types kilograms into a gram field. */
function WithUnit({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-3">
      {children}
      <span className="shrink-0 font-medium" data-testid="unit-suffix">
        {unit}
      </span>
    </span>
  );
}

export function ItemForm({ item, categories }: { item?: Tables<"items">; categories: string[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(item ? updateItem : createItem, {});
  const [baseUnit, setBaseUnit] = useState<BaseUnit>((item?.base_unit as BaseUnit | undefined) ?? "g");
  const unit = BASE_UNIT_LABEL[baseUnit];

  return (
    <form action={action} className="space-y-6" aria-label={item ? "แก้ไขวัตถุดิบ" : "เพิ่มวัตถุดิบ"}>
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      {state.ok && <Notice>{state.ok}</Notice>}
      {item && <input type="hidden" name="id" value={item.id} />}

      <div className="grid gap-6 md:grid-cols-2">
        {item ? (
          <Field label="รหัสวัตถุดิบ" hint="รหัสใช้อ้างอิงข้ามระบบ แก้ไขไม่ได้">
            <Input value={item.code} readOnly disabled />
          </Field>
        ) : (
          <Field label="รหัสวัตถุดิบ" hint="ตัวอักษรอังกฤษ ตัวเลข และขีด เช่น FISH-SAUCE">
            <Input name="code" required pattern="[A-Za-z0-9][A-Za-z0-9\-]*" autoCapitalize="characters" />
          </Field>
        )}
        <Field label="ชื่อวัตถุดิบ">
          <Input name="name_th" required defaultValue={item?.name_th} />
        </Field>
        <Field label="หมวด">
          <Input name="category" required list="item-categories" defaultValue={item?.category} />
          <datalist id="item-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        {item ? (
          <Field label="หน่วยฐาน" hint="ยอดสต็อก ล็อต และสูตรทั้งหมดเก็บเป็นหน่วยนี้ จึงแก้ไขไม่ได้">
            <Input value={baseUnitLabel(baseUnit)} readOnly disabled />
          </Field>
        ) : (
          <Field label="หน่วยฐาน" hint="ยอดสต็อกทั้งหมดเก็บเป็นหน่วยนี้ เลือกแล้วแก้ไขภายหลังไม่ได้">
            <Select name="base_unit" value={baseUnit} onChange={(e) => setBaseUnit(e.target.value as BaseUnit)}>
              {BASE_UNITS.map((u) => (
                <option key={u} value={u}>
                  {baseUnitLabel(u)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="กติกาล็อต">
          <Select name="lot_policy" defaultValue={item?.lot_policy ?? "FEFO"}>
            {LOT_POLICIES.map((p) => (
              <option key={p} value={p}>
                {LOT_POLICY_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="การจัดเก็บ">
          <Select name="storage" defaultValue={item?.storage ?? "cold"}>
            {STORAGE_TYPES.map((s) => (
              <option key={s} value={s}>
                {STORAGE_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="อายุเก็บ">
          <WithUnit unit="วัน">
            <Input
              name="shelf_life_days"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              defaultValue={item?.shelf_life_days}
              className="text-right text-table tabular-nums"
            />
          </WithUnit>
        </Field>
        <div className="hidden md:block" />
        <Field label="จุดสั่งซื้อ คลังกลาง">
          <WithUnit unit={unit}>
            <Input
              name="reorder_point_central"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              required
              defaultValue={item?.reorder_point_central ?? 0}
              className="text-right text-table tabular-nums"
            />
          </WithUnit>
        </Field>
        <Field label="จุดสั่งซื้อ แต่ละสาขา">
          <WithUnit unit={unit}>
            <Input
              name="reorder_point_branch"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              required
              defaultValue={item?.reorder_point_branch ?? 0}
              className="text-right text-table tabular-nums"
            />
          </WithUnit>
        </Field>
      </div>

      {item && (
        <>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="is_active" defaultChecked={item.is_active} className="size-5" />
            <span className="font-medium">ใช้งานอยู่</span>
          </label>
          <Field label="เหตุผลการแก้ไข (ถ้ามี)" hint="บันทึกในประวัติการแก้ไข">
            <Input name="reason" />
          </Field>
        </>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : item ? "บันทึกการแก้ไข" : "เพิ่มวัตถุดิบ"}
      </Button>
    </form>
  );
}
