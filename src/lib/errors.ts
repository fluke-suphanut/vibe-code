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
  reason_required: "กรุณาระบุเหตุผล",
  no_recipe: "เมนูหรือตัวเลือกนี้ยังไม่มีสูตรที่มีผล ณ เวลาขาย",
  recipe_version_locked: "เวอร์ชันนี้เริ่มใช้แล้ว แก้ไขไม่ได้ ให้สร้างเวอร์ชันใหม่แทน",
  effective_from_in_past: "วันเริ่มใช้ต้องไม่ย้อนหลัง",
  effective_from_out_of_order: "วันเริ่มใช้ต้องอยู่หลังเวอร์ชันก่อนหน้า และก่อนเวอร์ชันถัดไป",
  change_reason_required: "กรุณาระบุเหตุผลการเปลี่ยนสูตร",
  empty_recipe: "สูตรต้องมีส่วนผสมอย่างน้อยหนึ่งรายการ",
  duplicate_ingredient: "มีวัตถุดิบซ้ำในสูตร รวมเป็นแถวเดียว",
  invalid_adjustment: "การปรับส่วนผสมของตัวเลือกไม่ถูกต้อง",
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
