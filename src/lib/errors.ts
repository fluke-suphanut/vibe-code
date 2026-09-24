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
  self_approval_forbidden: "อนุมัติหรือปฏิเสธ PO ที่ตัวเองสร้าง แก้ไข หรือส่งอนุมัติไม่ได้",
  po_not_approved: "PO ยังไม่ได้รับอนุมัติ จึงส่งให้ผู้ขายไม่ได้",
  po_already_sent: "PO นี้ส่งให้ผู้ขายแล้ว",
  po_not_pending: "PO นี้ไม่ได้อยู่ในสถานะรออนุมัติ",
  po_not_draft: "ส่งอนุมัติได้เฉพาะ PO ร่าง",
  po_not_editable: "แก้ไขได้เฉพาะ PO ร่างหรือที่ถูกปฏิเสธ",
  po_empty: "PO ต้องมีอย่างน้อยหนึ่งรายการ",
  po_site_not_central: "PO ออกได้เฉพาะคลังกลาง ผู้ขายส่งของเข้าคลังกลางเท่านั้น",
  reason_required: "กรุณาระบุเหตุผล",
  price_required: "ไม่มีราคาตกลงของผู้ขายสำหรับวัตถุดิบและหน่วยนี้ กรุณาระบุราคา",
  supplier_inactive: "ผู้ขายนี้ปิดใช้งานแล้ว",
  item_inactive: "วัตถุดิบนี้ปิดใช้งานแล้ว",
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
