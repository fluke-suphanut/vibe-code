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
  self_approval_forbidden: "อนุมัติหรือปฏิเสธ PO ที่ตัวเองสร้าง แก้ไข หรือส่งอนุมัติไม่ได้",
  po_not_approved: "PO ยังไม่ได้รับอนุมัติ จึงส่งให้ผู้ขายไม่ได้",
  po_already_sent: "PO นี้ส่งให้ผู้ขายแล้ว",
  po_not_pending: "PO นี้ไม่ได้อยู่ในสถานะรออนุมัติ",
  po_not_draft: "ส่งอนุมัติได้เฉพาะ PO ร่าง",
  po_not_editable: "แก้ไขได้เฉพาะ PO ร่างหรือที่ถูกปฏิเสธ",
  po_empty: "PO ต้องมีอย่างน้อยหนึ่งรายการ",
  po_site_not_central: "PO ออกได้เฉพาะคลังกลาง ผู้ขายส่งของเข้าคลังกลางเท่านั้น",
  price_required: "ไม่มีราคาตกลงของผู้ขายสำหรับวัตถุดิบและหน่วยนี้ กรุณาระบุราคา",
  supplier_inactive: "ผู้ขายนี้ปิดใช้งานแล้ว",
  item_inactive: "วัตถุดิบนี้ปิดใช้งานแล้ว",
  insufficient_stock: "สต็อกไม่พอ",
  ledger_immutable: "แก้หรือลบรายการเคลื่อนไหวสต็อกไม่ได้ ต้องบันทึกรายการกลับรายการแทน",
  idempotency_key_required: "ไม่มีรหัสอ้างอิงรายการ (idempotency key)",
  idempotency_conflict: "รหัสอ้างอิงนี้ถูกใช้กับรายการอื่นแล้ว",
  invalid_reversal: "กลับรายการได้เฉพาะเข้าล็อตเดิมและทิศทางตรงข้ามกับรายการเดิม",
  already_reversed: "รายการนี้ถูกกลับรายการครบแล้ว",
  request_site_not_branch: "ขอเติมสินค้าได้เฉพาะสาขา คลังกลางเป็นผู้ส่งของ",
  request_empty: "คำขอต้องมีอย่างน้อยหนึ่งรายการที่จำนวนมากกว่า 0",
  duplicate_item: "มีวัตถุดิบนี้ในคำขอแล้ว รวมเป็นรายการเดียว",
  request_not_pending: "คำขอนี้ไม่ได้อยู่ในสถานะรออนุมัติ",
  request_not_approved: "จัดส่งได้เฉพาะคำขอที่อนุมัติแล้วและยังไม่ได้ส่ง",
  request_closed: "คำขอนี้ส่งของ รับของ หรือถูกปฏิเสธไปแล้ว",
  transfer_not_in_transit: "ใบโอนนี้รับของไปแล้ว",
  transfer_over_receipt: "จำนวนรับมากกว่าที่คลังส่งมาไม่ได้",
  discrepancy_note_required: "รับไม่ครบ กรุณาระบุสาเหตุหรือความเสียหายเพื่อสอบสวน",
  discrepancy_resolved: "ส่วนต่างนี้ปิดการสอบสวนแล้ว",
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
