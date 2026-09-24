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
  name_required: "กรุณาระบุชื่อ",
  invalid_code: "รหัสใช้ได้เฉพาะตัวอักษรอังกฤษพิมพ์ใหญ่ ตัวเลข และขีด (-) ไม่เกิน 32 ตัว",
  invalid_timezone: "เขตเวลาไม่ถูกต้อง",
  central_site_exists: "มีคลังกลางอยู่แล้ว ระบบรองรับคลังกลางเพียงแห่งเดียว",
  site_in_use: "ลบ site นี้ไม่ได้เพราะมีข้อมูลอ้างอิง ให้ปิดใช้งานแทน",
  location_in_use: "ลบจุดเก็บนี้ไม่ได้เพราะมีข้อมูลอ้างอิง ให้ปิดใช้งานแทน",
  roles_required: "กรุณาเลือกอย่างน้อยหนึ่งบทบาท",
  sites_required: "กรุณาเลือก site อย่างน้อยหนึ่งแห่ง หรือเลือกทุก site",
  email_taken: "อีเมลนี้มีผู้ใช้แล้ว",
  self_lockout_forbidden: "ไม่สามารถถอดบทบาทผู้ดูแลระบบหรือปิดใช้งานบัญชีของตัวเองได้",
  password_too_short: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร",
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
