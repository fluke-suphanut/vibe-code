// Thai labels for the stock ledger: movement types, expiry status and source documents.
import type { StatusTone } from "@/components/ui";
import type { Database } from "@/lib/db/types";

export type MovementType = Database["public"]["Enums"]["movement_type"];
export type ExpiryStatus = "expired" | "near_expiry" | "ok";

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  opening_balance: "ยอดตั้งต้น",
  receipt: "รับเข้า",
  transfer_out: "ส่งโอน",
  transfer_in: "รับโอน",
  sale: "ขาย (POS)",
  waste: "ของเสีย",
  restock_inspected: "คืนเข้าที่ผ่านตรวจ",
  count_adjustment: "ปรับยอดจากการตรวจนับ",
  adjustment: "ปรับยอด",
  reversal: "กลับรายการ",
};

export const EXPIRY_TONE: Record<ExpiryStatus, StatusTone> = {
  expired: "critical",
  near_expiry: "warning",
  ok: "neutral",
};

/** "หมดอายุ", "ใกล้หมดอายุ · หมดอายุวันนี้", "ใกล้หมดอายุ · อีก 2 วัน", or "ปกติ". */
export function expiryLabel(status: ExpiryStatus, daysToExpiry: number): string {
  if (status === "expired") return daysToExpiry === -1 ? "หมดอายุ (เมื่อวาน)" : `หมดอายุ (${-daysToExpiry} วันแล้ว)`;
  if (status === "near_expiry") return daysToExpiry === 0 ? "ใกล้หมดอายุ · หมดอายุวันนี้" : `ใกล้หมดอายุ · อีก ${daysToExpiry} วัน`;
  return "ปกติ";
}

export const EXPIRY_FILTERS: { value: "" | ExpiryStatus; label: string }[] = [
  { value: "", label: "ทุกสถานะ" },
  { value: "expired", label: "หมดอายุ" },
  { value: "near_expiry", label: "ใกล้หมดอายุ" },
  { value: "ok", label: "ปกติ" },
];

const SOURCE_LABEL: Record<string, string> = {
  opening_balance: "ยอดตั้งต้น",
  adjustment: "ปรับยอด",
  goods_receipt: "ใบรับสินค้า",
  transfer: "ใบโอน",
  pos_line: "รายการขาย POS",
  waste_record: "บันทึกของเสีย",
  stock_count: "ใบตรวจนับ",
};

/** "ยอดตั้งต้น OPENING-CW-PORK-A"; unknown source types are shown as stored. */
export const sourceLabel = (type: string, id: string) => `${SOURCE_LABEL[type] ?? type} ${id}`;
