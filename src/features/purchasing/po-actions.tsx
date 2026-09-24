"use client";

import { useActionState } from "react";
import { Button, Field, Input, Notice, Textarea } from "@/components/ui";
import {
  approvePurchaseOrder,
  rejectPurchaseOrder,
  sendPurchaseOrder,
  submitPurchaseOrder,
  type ActionState,
} from "./actions";

function Result({ state }: { state: ActionState }) {
  if (state.error) return <Notice tone="critical">{state.error}</Notice>;
  if (state.ok) return <Notice>{state.ok}</Notice>;
  return null;
}

export function SubmitPoForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(submitPurchaseOrder, {});
  return (
    <form action={action} aria-label="ส่งอนุมัติ">
      <Result state={state} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังส่ง…" : "ส่งอนุมัติ"}
      </Button>
    </form>
  );
}

export function SendPoForm({ id, supplierName }: { id: string; supplierName: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(sendPurchaseOrder, {});
  return (
    <form action={action} aria-label="ส่ง PO ให้ผู้ขาย" className="space-y-4">
      <Result state={state} />
      <p>บันทึกว่าได้ส่ง PO นี้ให้ {supplierName} แล้ว</p>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "ส่งให้ผู้ขาย"}
      </Button>
    </form>
  );
}

/** Approve with an optional note, or reject with a required reason. */
export function DecidePoForms({ id }: { id: string }) {
  const [approved, approve, approving] = useActionState<ActionState, FormData>(approvePurchaseOrder, {});
  const [rejected, reject, rejecting] = useActionState<ActionState, FormData>(rejectPurchaseOrder, {});
  const busy = approving || rejecting;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <form action={approve} aria-label="อนุมัติ PO" className="space-y-4">
        <Result state={approved} />
        <input type="hidden" name="id" value={id} />
        <Field label="หมายเหตุการอนุมัติ (ถ้ามี)">
          <Input name="note" />
        </Field>
        <Button type="submit" disabled={busy}>
          {approving ? "กำลังอนุมัติ…" : "อนุมัติ"}
        </Button>
      </form>
      <form action={reject} aria-label="ปฏิเสธ PO" className="space-y-4">
        <Result state={rejected} />
        <input type="hidden" name="id" value={id} />
        <Field label="เหตุผลที่ปฏิเสธ">
          <Textarea name="reason" required rows={2} />
        </Field>
        <Button type="submit" variant="secondary" disabled={busy}>
          {rejecting ? "กำลังบันทึก…" : "ปฏิเสธ"}
        </Button>
      </form>
    </div>
  );
}
