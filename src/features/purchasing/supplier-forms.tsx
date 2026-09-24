"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { BASE_UNIT_LABEL, formatQty } from "@/lib/format";
import { deleteSupplierPrice, saveSupplier, saveSupplierPrice, type ActionState } from "./actions";
import type { FormItem } from "./po-form";

function Result({ state }: { state: ActionState }) {
  if (state.error) return <Notice tone="critical">{state.error}</Notice>;
  if (state.ok) return <Notice>{state.ok}</Notice>;
  return null;
}

type SupplierFields = {
  id: string;
  code: string;
  name_th: string;
  contact: string | null;
  lead_time_days: number;
  is_active: boolean;
};

export function SupplierForm({ supplier }: { supplier?: SupplierFields }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSupplier, {});
  return (
    <form action={action} className="space-y-6" aria-label={supplier ? "แก้ไขผู้ขาย" : "เพิ่มผู้ขาย"}>
      <Result state={state} />
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <div className="grid gap-6 md:grid-cols-2">
        {supplier ? (
          <Field label="รหัสผู้ขาย" hint="รหัสใช้อ้างอิงใน PO แก้ไขไม่ได้">
            <Input value={supplier.code} readOnly disabled />
          </Field>
        ) : (
          <Field label="รหัสผู้ขาย" hint="ตัวอักษรอังกฤษ ตัวเลข และขีด เช่น SUP-FRUIT">
            <Input name="code" required pattern="[A-Za-z0-9][A-Za-z0-9\-]*" autoCapitalize="characters" />
          </Field>
        )}
        <Field label="ชื่อผู้ขาย">
          <Input name="name_th" required defaultValue={supplier?.name_th} />
        </Field>
        <Field label="ช่องทางติดต่อ">
          <Input name="contact" defaultValue={supplier?.contact ?? ""} placeholder="อีเมล โทรศัพท์ หรือ LINE" />
        </Field>
        <Field label="ระยะเวลาส่งของ (วัน)">
          <Input
            name="lead_time_days"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            required
            defaultValue={supplier?.lead_time_days ?? 1}
            className="text-right text-table tabular-nums"
          />
        </Field>
        {supplier && (
          <>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="is_active" defaultChecked={supplier.is_active} className="size-5" />
              <span>เปิดใช้งาน (ปิดแล้วสร้าง PO ใหม่กับผู้ขายนี้ไม่ได้)</span>
            </label>
            <Field label="เหตุผลการแก้ไข (ถ้ามี)">
              <Input name="reason" />
            </Field>
          </>
        )}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : supplier ? "บันทึกข้อมูลผู้ขาย" : "เพิ่มผู้ขาย"}
      </Button>
    </form>
  );
}

/** Add a price, or change the price of an item/unit the supplier already has. */
export function PriceForm({ supplierId, items }: { supplierId: string; items: FormItem[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSupplierPrice, {});
  const [itemId, setItemId] = useState("");
  const item = items.find((i) => i.id === itemId);
  return (
    <form action={action} className="space-y-6" aria-label="บันทึกราคา">
      <Result state={state} />
      <input type="hidden" name="supplier_id" value={supplierId} />
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="วัตถุดิบ">
          <Select name="item_id" required value={itemId} onChange={(e) => setItemId(e.target.value)}>
            <option value="" disabled>
              เลือกวัตถุดิบ
            </option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name_th} ({i.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="หน่วยซื้อ">
          <Select name="purchase_unit" required disabled={!item} key={itemId}>
            {item?.units.map((u) => (
              <option key={u.unit} value={u.unit}>
                {u.unit} ({formatQty(u.to_base, item.base_unit)})
              </option>
            ))}
            {item && <option value={item.base_unit}>{BASE_UNIT_LABEL[item.base_unit]} (หน่วยฐาน)</option>}
          </Select>
        </Field>
        <Field label="ราคาต่อหน่วยซื้อ (บาท)" hint="ไม่รวมภาษีและค่าส่ง">
          <Input
            name="price_thb"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            required
            className="text-right text-table tabular-nums"
          />
        </Field>
        <Field label="สั่งขั้นต่ำ (หน่วยซื้อ)">
          <Input
            name="min_order_qty"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            defaultValue={0}
            className="text-right text-table tabular-nums"
          />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "บันทึกราคา"}
      </Button>
    </form>
  );
}

export function DeletePriceButton({
  supplierId,
  priceId,
  label,
}: {
  supplierId: string;
  priceId: string;
  label: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(deleteSupplierPrice, {});
  return (
    <form action={action}>
      <input type="hidden" name="supplier_id" value={supplierId} />
      <input type="hidden" name="price_id" value={priceId} />
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      <Button type="submit" variant="secondary" disabled={pending}>
        ลบราคา {label}
      </Button>
    </form>
  );
}
