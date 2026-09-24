import type { AppRole } from "@/lib/auth";

export type NavItem = {
  href: string;
  label: string;
  /** Roles that see this entry; omit for every signed-in user. */
  roles?: readonly AppRole[];
};

// Main navigation. Each ticket appends its own entries (one line each, keep this order):
// overview, stock, purchasing, receiving, transfers, POS, waste, counts, recipes, reports, settings.
export const NAV: NavItem[] = [
  { href: "/", label: "ภาพรวม" },
  { href: "/items", label: "วัตถุดิบ" },
  { href: "/settings", label: "ตั้งค่า", roles: ["admin"] },
];

export function navFor(roles: readonly AppRole[]): NavItem[] {
  return NAV.filter((item) => !item.roles || item.roles.some((r) => roles.includes(r)));
}
