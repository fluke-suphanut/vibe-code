// Domain functions raise a machine code as the exception message (e.g. `raise exception 'insufficient_stock'`).
// This maps codes to Thai UI copy. Tickets add their codes here, one line each.
const MESSAGES: Record<string, string> = {
  forbidden: "คุณไม่มีสิทธิ์ทำรายการนี้",
  not_found: "ไม่พบรายการ",
  invalid_input: "ข้อมูลไม่ถูกต้อง",
  unknown_unit: "หน่วยนี้ไม่มีอัตราแปลงสำหรับวัตถุดิบนี้",
  duplicate_code: "รหัสนี้มีอยู่แล้ว",
  unit_is_base: "หน่วยฐาน (g, ml, pc) แปลงเป็น 1 อยู่แล้ว ไม่ต้องเพิ่มเป็นหน่วยแปลง",
  invalid_conversion: "อัตราแปลงต้องมากกว่า 0",
  insufficient_stock: "สต็อกไม่พอ",
  ledger_immutable: "แก้หรือลบรายการเคลื่อนไหวสต็อกไม่ได้ ต้องบันทึกรายการกลับรายการแทน",
  idempotency_key_required: "ไม่มีรหัสอ้างอิงรายการ (idempotency key)",
  idempotency_conflict: "รหัสอ้างอิงนี้ถูกใช้กับรายการอื่นแล้ว",
  invalid_reversal: "กลับรายการได้เฉพาะเข้าล็อตเดิมและทิศทางตรงข้ามกับรายการเดิม",
  already_reversed: "รายการนี้ถูกกลับรายการครบแล้ว",
  reason_required: "ต้องระบุเหตุผล",
};

type PgError = { message?: string; code?: string } | null | undefined;

/** Thai message for an error returned by `supabase.rpc`/queries or thrown by postgres.js. */
export function errorMessage(error: PgError): string {
  const code = error?.message?.trim() ?? "";
  if (MESSAGES[code]) return MESSAGES[code];
  if (error?.code === "42501" || /permission denied|row-level security/i.test(code)) return MESSAGES.forbidden;
  return "เกิดข้อผิดพลาด กรุณาลองใหม่";
}

/** The machine code of a domain error, for branching in actions and tests. */
export function errorCode(error: PgError): string | undefined {
  const code = error?.message?.trim();
  return code && /^[a-z_]+$/.test(code) ? code : undefined;
}
