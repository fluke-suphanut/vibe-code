"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select, Status, Textarea } from "@/components/ui";
import { EXPIRY_TONE, expiryLabel } from "@/features/stock/labels";
import { errorMessage } from "@/lib/errors";
import { BASE_UNIT_LABEL, formatDate, formatNumber, formatQty, formatTHB } from "@/lib/format";
import { toBase } from "@/lib/units";
import { recordWaste, type WasteActionState } from "./actions";
import { WASTE_TYPE_LABEL, WASTE_TYPES, type WasteType } from "./labels";
import type { WasteLot } from "./queries";

/** Safe numeric parse for previews; NaN for anything that is not a plain positive number. */
const parse = (value: string) => {
  const v = value.replace(/,/g, "").trim();
  return /^\d*(\.\d+)?$/.test(v) && v !== "" ? Number(v) : Number.NaN;
};

export function WasteForm({
  lots,
  idempotencyKey,
  initialLotId,
}: {
  lots: WasteLot[];
  idempotencyKey: string;
  initialLotId?: string;
}) {
  const [state, action, pending] = useActionState<WasteActionState, FormData>(recordWaste, {});
  const [lotId, setLotId] = useState(lots.some((l) => l.lot_id === initialLotId) ? initialLotId! : "");
  const lot = lots.find((l) => l.lot_id === lotId);
  const [unit, setUnit] = useState(lot?.base_unit ?? "");
  const [qty, setQty] = useState("");
  const [wasteType, setWasteType] = useState<WasteType | "">(lot?.expiry_status === "expired" ? "expired" : "");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");

  const chooseLot = (id: string) => {
    const next = lots.find((l) => l.lot_id === id);
    setLotId(id);
    setUnit(next?.base_unit ?? "");
    if (next?.expiry_status === "expired" && !wasteType) setWasteType("expired");
  };

  // Lots grouped by item for the picker, in the order the query returned them (pick order).
  const groups: { key: string; label: string; lots: WasteLot[] }[] = [];
  for (const l of lots) {
    const last = groups[groups.length - 1];
    if (last?.key === l.item_id) last.lots.push(l);
    else groups.push({ key: l.item_id, label: `${l.item_name_th} (${l.item_code})`, lots: [l] });
  }

  let preview: { text: string; over: boolean } | null = null;
  const amount = parse(qty);
  if (lot && Number.isFinite(amount) && amount > 0 && unit) {
    try {
      const base = toBase({ base_unit: lot.base_unit, units: lot.units }, amount, unit);
      const value = base * Number(lot.unit_cost_thb);
      preview = {
        text: `${unit === lot.base_unit ? "" : `= ${formatQty(base, lot.base_unit)} · `}มูลค่าประมาณ ${formatTHB(value)}`,
        over: base > Number(lot.available_qty),
      };
    } catch {
      preview = { text: errorMessage({ message: "unknown_unit" }), over: false };
    }
  }

  return (
    <form action={action} className="space-y-8" aria-label="บันทึกของเสีย" data-testid="waste-form">
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      <input type="hidden" name="idempotency_key" value={idempotencyKey} />
      <input type="hidden" name="base_unit" value={lot?.base_unit ?? ""} />

      <Field label="ล็อต" hint="ล็อตของ site นี้ที่ยังมียอดคงเหลือ เรียงตามลำดับที่ระบบตัด รวมล็อตที่หมดอายุแล้ว">
        <Select name="lot_id" required value={lotId} onChange={(e) => chooseLot(e.target.value)}>
          <option value="" disabled>
            เลือกล็อต
          </option>
          {groups.map((g) => (
            <optgroup key={g.key} label={g.label}>
              {g.lots.map((l) => (
                <option key={l.lot_id} value={l.lot_id}>
                  {l.lot_code} · คงเหลือ {formatQty(l.available_qty, l.base_unit)} · หมดอายุ {formatDate(l.expires_on)}
                  {l.expiry_status === "expired" ? " (หมดอายุแล้ว)" : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      {lot && (
        <dl
          className="grid gap-x-8 gap-y-3 bg-parchment-canvas p-4 text-table md:grid-cols-2 lg:grid-cols-4"
          data-testid="waste-lot-summary"
        >
          <div>
            <dt className="font-medium">วัตถุดิบ</dt>
            <dd>
              {lot.item_name_th} · {lot.location_name_th}
            </dd>
          </div>
          <div>
            <dt className="font-medium">คงเหลือที่บันทึกได้</dt>
            <dd className="tabular-nums" data-testid="waste-lot-available">
              {formatQty(lot.available_qty, lot.base_unit)}
              {lot.units.map(
                (u) => ` · ${formatNumber(Math.floor((Number(lot.available_qty) / u.to_base) * 100) / 100)} ${u.unit}`,
              )}
            </dd>
          </div>
          <div>
            <dt className="font-medium">หมดอายุ</dt>
            <dd>
              {formatDate(lot.expires_on)}{" "}
              <Status tone={EXPIRY_TONE[lot.expiry_status]}>
                {expiryLabel(lot.expiry_status, lot.days_to_expiry)}
              </Status>
            </dd>
          </div>
          <div>
            <dt className="font-medium">ต้นทุนล็อต</dt>
            <dd className="tabular-nums">
              {formatNumber(lot.unit_cost_thb)} บาท ต่อ 1 {BASE_UNIT_LABEL[lot.base_unit]}
            </dd>
          </div>
        </dl>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Field label="จำนวนที่เสีย">
          <Input
            name="qty"
            inputMode="decimal"
            required
            autoComplete="off"
            className="text-right tabular-nums"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </Field>
        <Field label="หน่วย">
          <Select name="unit" required value={unit} onChange={(e) => setUnit(e.target.value)} disabled={!lot}>
            {!lot && <option value="">เลือกล็อตก่อน</option>}
            {lot && <option value={lot.base_unit}>{BASE_UNIT_LABEL[lot.base_unit]}</option>}
            {lot?.units.map((u) => (
              <option key={u.unit} value={u.unit}>
                {u.unit} ({formatQty(u.to_base, lot.base_unit)})
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {preview && (
        <p data-testid="waste-preview" className="tabular-nums">
          {preview.text}
          {preview.over && (
            <>
              {" "}
              <Status tone="critical">เกินยอดคงเหลือของล็อต</Status>
            </>
          )}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Field label="ประเภทของเสีย">
          <Select
            name="waste_type"
            required
            value={wasteType}
            onChange={(e) => setWasteType(e.target.value as WasteType)}
          >
            <option value="" disabled>
              เลือกประเภท
            </option>
            {WASTE_TYPES.map((t) => (
              <option key={t} value={t}>
                {WASTE_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="หลักฐาน (ถ้ามี)" hint="ลิงก์รูปภาพ หรือเลขอ้างอิงเอกสาร">
          <Input name="evidence" maxLength={500} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
        </Field>
      </div>
      <Field label="เหตุผล" hint="เช่น ส่งกลิ่น เก็บในตู้เย็นไม่พอ ทำหล่น">
        <Textarea name="reason" required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>

      <Button type="submit" disabled={pending || !lot}>
        {pending ? "กำลังบันทึก…" : "บันทึกของเสีย"}
      </Button>
    </form>
  );
}
