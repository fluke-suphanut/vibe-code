import type { AppRole } from "@/lib/auth";

/** Sidebar sections, in display order. */
export const NAV_GROUPS = ["ภาพรวม", "คลังสินค้า", "จัดซื้อ", "ครัวและ POS", "รายงาน", "ระบบ"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export type NavItem = {
  href: string;
  label: string;
  /** Roles that see this entry; omit for every signed-in user. */
  roles?: readonly AppRole[];
  /** Sidebar section; entries without one are listed under "ระบบ". */
  group?: NavGroup;
  /** lucide icon name, mapped in src/app/(app)/sidebar.tsx (unknown names fall back to a dot). */
  icon?: string;
};

const PURCHASING_READERS: AppRole[] = ["admin", "purchasing_manager", "approver", "warehouse_staff", "executive"];

// Main navigation. Each ticket appends its own entries (one entry each, with group and icon):
// overview, stock, purchasing, receiving, transfers, POS, waste, counts, recipes, reports, settings.
export const NAV: NavItem[] = [
  { href: "/", label: "ภาพรวม", group: "ภาพรวม", icon: "LayoutDashboard" },
  { href: "/stock", label: "สต็อกและล็อต", group: "คลังสินค้า", icon: "Boxes" },
  { href: "/items", label: "วัตถุดิบ", group: "คลังสินค้า", icon: "Carrot" },
  { href: "/purchase-orders", label: "ใบสั่งซื้อ", roles: PURCHASING_READERS, group: "จัดซื้อ", icon: "FileText" },
  { href: "/suppliers", label: "ผู้ขาย", roles: PURCHASING_READERS, group: "จัดซื้อ", icon: "Store" },
  { href: "/transfers", label: "เติมสาขา", group: "คลังสินค้า", icon: "Truck" },
  { href: "/waste", label: "ของเสีย", group: "คลังสินค้า", icon: "Trash2" },
  { href: "/recipes", label: "สูตรอาหาร", group: "ครัวและ POS", icon: "ChefHat" },
  { href: "/settings", label: "ตั้งค่า", roles: ["admin"], group: "ระบบ", icon: "Settings" },
];

export function navFor(roles: readonly AppRole[]): NavItem[] {
  return NAV.filter((item) => !item.roles || item.roles.some((r) => roles.includes(r)));
}

/** Visible entries grouped for the sidebar, preserving NAV order inside each group. */
export function groupedNav(items: readonly NavItem[]): { group: NavGroup; items: NavItem[] }[] {
  return NAV_GROUPS.map((group) => ({
    group,
    items: items.filter((i) => (i.group ?? "ระบบ") === group),
  })).filter((g) => g.items.length > 0);
}
