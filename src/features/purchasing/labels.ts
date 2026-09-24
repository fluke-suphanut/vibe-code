// Thai labels and status tones for purchase orders.
import type { StatusTone } from "@/components/ui";
import type { AppRole } from "@/lib/auth";
import type { Database } from "@/lib/db/types";

export type PoStatus = Database["public"]["Enums"]["po_status"];

export const PO_STATUSES: PoStatus[] = [
  "draft",
  "pending_approval",
  "approved",
  "rejected",
  "sent",
  "partially_received",
  "received",
  "cancelled",
];

export const PO_STATUS_LABEL: Record<PoStatus, string> = {
  draft: "ร่าง",
  pending_approval: "รออนุมัติ",
  approved: "อนุมัติแล้ว",
  rejected: "ถูกปฏิเสธ",
  sent: "ส่งผู้ขายแล้ว",
  partially_received: "รับบางส่วน",
  received: "รับครบ",
  cancelled: "ยกเลิก",
};

// .claude/rules/ui.md: rejected is critical, waiting on someone is a warning, the rest neutral.
export const PO_STATUS_TONE: Record<PoStatus, StatusTone> = {
  draft: "neutral",
  pending_approval: "warning",
  approved: "neutral",
  rejected: "critical",
  sent: "neutral",
  partially_received: "warning",
  received: "neutral",
  cancelled: "neutral",
};

export const isPoStatus = (value: string): value is PoStatus => (PO_STATUSES as string[]).includes(value);

/** Roles that can open the purchasing screens (matches the RLS read policy). */
export const PURCHASING_READERS: readonly AppRole[] = [
  "admin",
  "purchasing_manager",
  "approver",
  "warehouse_staff",
  "executive",
];
/** Roles that may add or change suppliers and their prices. */
export const SUPPLIER_EDITORS: readonly AppRole[] = ["admin", "purchasing_manager"];
