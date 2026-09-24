import type { AppRole } from "@/lib/auth";

// Thai labels for settings screens and the audit history.

export const ROLES: readonly AppRole[] = [
  "admin",
  "purchasing_manager",
  "approver",
  "warehouse_staff",
  "branch_manager",
  "branch_staff",
  "executive",
];

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "ผู้ดูแลระบบ",
  purchasing_manager: "ผู้จัดการจัดซื้อ",
  approver: "ผู้อนุมัติ",
  warehouse_staff: "พนักงานคลังกลาง",
  branch_manager: "ผู้จัดการสาขา",
  branch_staff: "พนักงานสาขา",
  executive: "ผู้บริหาร",
};

export const SITE_TYPE_LABEL: Record<"central" | "branch", string> = { central: "คลังกลาง", branch: "สาขา" };

export const ENTITY_LABEL: Record<string, string> = { site: "site", location: "จุดเก็บ", app_user: "ผู้ใช้" };

export const ACTION_LABEL: Record<string, string> = { create: "เพิ่ม", update: "แก้ไข", delete: "ลบ" };

/** Fields shown in the change list, in display order; others (ids, timestamps) are left out. */
export const FIELD_LABEL: Record<string, string> = {
  code: "รหัส",
  type: "ประเภท",
  name_th: "ชื่อ",
  email: "อีเมล",
  timezone: "เขตเวลา",
  is_pilot: "สาขานำร่อง",
  is_active: "ใช้งาน",
  all_sites: "ทุก site",
  roles: "บทบาท",
  sites: "site ที่เข้าถึง",
};

export const activeLabel = (active: boolean) => (active ? "ใช้งาน" : "ปิดใช้งาน");
