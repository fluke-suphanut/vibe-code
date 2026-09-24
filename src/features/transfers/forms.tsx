"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select, Textarea } from "@/components/ui";
import { BASE_UNIT_LABEL, formatQty } from "@/lib/format";
import type { BaseUnit } from "@/lib/units";
import {
  approveRequest,
  receiveShipment,
  rejectRequest,
  resolveDiscrepancy,
  shipRequest,
  type ActionState,
} from "./actions";

// React resets uncontrolled fields after a form action, so fields that must survive a rejected
// submit (quantities and notes the user typed) are controlled.

function Result({ state }: { state: ActionState }) {
  if (state.error) return <Notice tone="critical">{state.error}</Notice>;
  if (state.ok) return <Notice>{state.ok}</Notice>;
  return null;
}

/** Controlled text fields keyed by name. */
function useFields(initial: Record<string, string>) {
  const [values, setValues] = useState(initial);
  const bind = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  return bind;
}

type LineRef = { itemId: string; code: string; name: string; baseUnit: BaseUnit; qty: string };

const qtyInput = "text-right text-table tabular-nums";
const plain = (qty: string) => String(Number(qty));

/** Approve as requested, or with changed quantities (the branch sees the note). */
export function ApproveRequestForm({ id, lines }: { id: string; lines: LineRef[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(approveRequest, {});
  const field = useFields(Object.fromEntries(lines.map((l) => [`qty_${l.itemId}`, plain(l.qty)])));
  return (
    <form action={action} aria-label="อนุมัติคำขอ" className="space-y-6">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => l.itemId))} />
      <div className="grid gap-4 md:grid-cols-2">
        {lines.map((l) => (
          <Field
            key={l.itemId}
            label={`อนุมัติ ${l.name} (${BASE_UNIT_LABEL[l.baseUnit]})`}
            hint={`ขอ ${formatQty(l.qty, l.baseUnit)} · ใส่ 0 เพื่อไม่ส่งรายการนี้`}
          >
            <Input
              {...field(`qty_${l.itemId}`)}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              required
              className={qtyInput}
            />
          </Field>
        ))}
      </div>
      <Field label="หมายเหตุถึงสาขา" hint="ต้องระบุเมื่ออนุมัติจำนวนต่างจากที่ขอ">
        <Input {...field("note")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังอนุมัติ…" : "อนุมัติคำขอ"}
      </Button>
    </form>
  );
}

export function RejectRequestForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(rejectRequest, {});
  const field = useFields({});
  return (
    <form action={action} aria-label="ปฏิเสธคำขอ" className="space-y-4">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <Field label="เหตุผลที่ปฏิเสธ">
        <Textarea {...field("reason")} required rows={2} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "ปฏิเสธคำขอ"}
      </Button>
    </form>
  );
}

export function ShipForm({ id, code, disabled }: { id: string; code: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(shipRequest, {});
  return (
    <form action={action} aria-label="ยืนยันส่ง" className="space-y-4">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="code" value={code} />
      <p>เมื่อยืนยัน ระบบตัดล็อตตามรายการด้านบนออกจากคลังกลาง และนับเป็นยอดระหว่างขนส่งจนกว่าสาขาจะยืนยันรับ</p>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? "กำลังบันทึก…" : "ยืนยันส่ง"}
      </Button>
    </form>
  );
}

type ReceiveLine = LineRef & { defaultLocation: string };

/** The branch enters what actually arrived per line; a shortfall needs a note. */
export function ReceiveForm({
  id,
  code,
  lines,
  locations,
}: {
  id: string;
  code: string;
  lines: ReceiveLine[];
  locations: { id: string; code: string; name_th: string }[];
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(receiveShipment, {});
  const field = useFields(
    Object.fromEntries(
      lines.flatMap((l) => [
        [`qty_${l.itemId}`, plain(l.qty)],
        [`location_${l.itemId}`, l.defaultLocation],
      ]),
    ),
  );
  return (
    <form action={action} aria-label="ยืนยันรับของ" className="space-y-6">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => l.itemId))} />
      <ol className="space-y-4">
        {lines.map((l) => (
          <li key={l.itemId} className="bg-paper-white p-4" data-testid={`receive-${l.code}`}>
            <p className="mb-4 font-medium">
              {l.name} · ส่งมา {formatQty(l.qty, l.baseUnit)}
            </p>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1fr_2fr_1.5fr]">
              <Field label={`รับจริง ${l.name} (${BASE_UNIT_LABEL[l.baseUnit]})`}>
                <Input
                  {...field(`qty_${l.itemId}`)}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  required
                  className={qtyInput}
                />
              </Field>
              <Field label={`หมายเหตุ ${l.name}`} hint="ต้องระบุเมื่อรับไม่ครบ เช่น ถุงรั่ว ของเสียหาย">
                <Input {...field(`note_${l.itemId}`)} />
              </Field>
              <Field label={`จัดเก็บที่ ${l.name}`}>
                <Select {...field(`location_${l.itemId}`)}>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name_th} ({loc.code})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </li>
        ))}
      </ol>
      <Field label="หมายเหตุการรับ (ถ้ามี)">
        <Input {...field("note")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "ยืนยันรับของ"}
      </Button>
    </form>
  );
}

export function ResolveDiscrepancyForm({ id, transferId, label }: { id: string; transferId: string; label: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(resolveDiscrepancy, {});
  const field = useFields({});
  return (
    <form action={action} aria-label={`ปิดการสอบสวน ${label}`} className="space-y-4">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="transfer_id" value={transferId} />
      <Field label="ผลการสอบสวน">
        <Textarea {...field("resolution")} required rows={2} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "ปิดการสอบสวน"}
      </Button>
    </form>
  );
}
