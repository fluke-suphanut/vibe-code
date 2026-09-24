// Thai labels and status tones for branch replenishment (requests, transfers, discrepancies).
import type { StatusTone } from "@/components/ui";
import type { AppRole } from "@/lib/auth";
import type { Database } from "@/lib/db/types";

type Enums = Database["public"]["Enums"];
export type RequestStatus = Enums["replenishment_status"];
export type TransferStatus = Enums["transfer_status"];
export type DiscrepancyStatus = Enums["discrepancy_status"];

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  submitted: "รออนุมัติ",
  approved: "รอจัดของและส่ง",
  rejected: "ถูกปฏิเสธ",
  shipped: "ระหว่างขนส่ง",
  received: "รับแล้ว",
};

// .claude/rules/ui.md: rejected is critical, waiting on someone is a warning, done is neutral.
export const REQUEST_STATUS_TONE: Record<RequestStatus, StatusTone> = {
  submitted: "warning",
  approved: "warning",
  rejected: "critical",
  shipped: "warning",
  received: "neutral",
};

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  in_transit: "ระหว่างขนส่ง",
  received: "รับแล้ว",
};
export const TRANSFER_STATUS_TONE: Record<TransferStatus, StatusTone> = {
  in_transit: "warning",
  received: "neutral",
};

export const DISCREPANCY_STATUS_LABEL: Record<DiscrepancyStatus, string> = {
  under_investigation: "ส่วนต่าง · รอสอบสวน",
  resolved: "ปิดการสอบสวนแล้ว",
};
export const DISCREPANCY_STATUS_TONE: Record<DiscrepancyStatus, StatusTone> = {
  under_investigation: "warning",
  resolved: "neutral",
};

/** Roles that act for the warehouse: approve, pick, ship, resolve discrepancies. */
export const WAREHOUSE_ROLES: readonly AppRole[] = ["warehouse_staff"];
/** Roles that ask for stock. */
export const REQUESTER_ROLES: readonly AppRole[] = ["branch_manager"];
/** Roles that confirm what arrived at a branch. */
export const RECEIVER_ROLES: readonly AppRole[] = ["branch_manager", "branch_staff"];
