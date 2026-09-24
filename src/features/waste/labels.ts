// Thai labels for waste records.
import type { AppRole } from "@/lib/auth";
import type { Database } from "@/lib/db/types";

export type WasteType = Database["public"]["Enums"]["waste_type"];

export const WASTE_TYPES: WasteType[] = ["expired", "damaged", "spoiled", "prep_loss", "customer_return", "other"];

export const WASTE_TYPE_LABEL: Record<WasteType, string> = {
  expired: "หมดอายุ",
  damaged: "เสียหาย/ชำรุด",
  spoiled: "เน่าเสีย",
  prep_loss: "สูญเสียระหว่างเตรียม",
  customer_return: "ลูกค้าคืน",
  other: "อื่น ๆ",
};

export const isWasteType = (value: string): value is WasteType => (WASTE_TYPES as string[]).includes(value);

/** Roles public.record_waste accepts; the database enforces the same list. */
export const WASTE_RECORDER_ROLES: readonly AppRole[] = ["admin", "warehouse_staff", "branch_manager", "branch_staff"];
