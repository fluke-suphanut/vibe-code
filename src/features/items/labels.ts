// Thai labels for item master enums, shared by the item screens.
import type { Database } from "@/lib/db/types";
import { BASE_UNIT_LABEL } from "@/lib/format";
import { BASE_UNIT_NAME, type BaseUnit } from "@/lib/units";

export type LotPolicy = Database["public"]["Enums"]["lot_policy"];
export type StorageType = Database["public"]["Enums"]["storage_type"];

export const LOT_POLICIES: LotPolicy[] = ["FEFO", "FIFO"];
export const STORAGE_TYPES: StorageType[] = ["cold", "frozen", "dry"];

export const LOT_POLICY_LABEL: Record<LotPolicy, string> = {
  FEFO: "FEFO — หมดอายุก่อน ใช้ก่อน",
  FIFO: "FIFO — รับก่อน ใช้ก่อน",
};

export const STORAGE_LABEL: Record<StorageType, string> = {
  cold: "แช่เย็น",
  frozen: "แช่แข็ง",
  dry: "ของแห้ง/อุณหภูมิห้อง",
};

/** "มล. (มิลลิลิตร)"; "ชิ้น/ฟอง/ลูก" when the name already contains the short label. */
export const baseUnitLabel = (unit: BaseUnit) =>
  BASE_UNIT_NAME[unit].includes(BASE_UNIT_LABEL[unit])
    ? BASE_UNIT_NAME[unit]
    : `${BASE_UNIT_LABEL[unit]} (${BASE_UNIT_NAME[unit]})`;
