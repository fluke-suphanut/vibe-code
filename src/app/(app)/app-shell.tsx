"use client";

import {
  Boxes,
  Carrot,
  ChartColumn,
  ChefHat,
  ClipboardCheck,
  Circle,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  ReceiptText,
  Settings,
  Store,
  Trash2,
  Truck,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar, cx } from "@/components/ui";
import type { NavGroup } from "@/lib/nav";
import { logout } from "../login/actions";

const ICONS: Record<string, LucideIcon> = {
  Boxes,
  Carrot,
  ChartColumn,
  ChefHat,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  PackageCheck,
  ReceiptText,
  Settings,
  Store,
  Trash2,
  Truck,
  UtensilsCrossed,
};

export type ShellNavGroup = { group: NavGroup; items: { href: string; label: string; icon?: string }[] };

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

/**
 * Signed-in frame. One <nav> serves every width:
 *  - ≥1024px: full sidebar with section titles;
 *  - 768–1023px: icon rail (labels stay as accessible names);
 *  - <768px: off-canvas drawer opened from the top bar.
 */
export function AppShell({
  nav,
  userName,
  roleLabel,
  today,
  siteSwitcher,
  children,
}: {
  nav: ShellNavGroup[];
  userName: string;
  roleLabel: string;
  today: string;
  siteSwitcher: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // The drawer remembers the path it was opened on, so navigating closes it without an effect.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = openedAt === pathname;
  const setOpen = (value: boolean) => setOpenedAt(value ? pathname : null);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[72px_1fr] lg:grid-cols-[264px_1fr]">
      {open && (
        <button
          type="button"
          aria-label="ปิดเมนู"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-[2px] md:hidden"
        />
      )}

      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-sidebar text-sidebar-ink transition-transform duration-300 ease-out md:sticky md:top-0 md:h-screen md:w-auto md:translate-x-0",
          open ? "translate-x-0 shadow-lg" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-3 px-5 md:justify-center md:px-0 lg:justify-start lg:px-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-rose-500 to-primary text-white shadow-primary">
            <UtensilsCrossed className="size-5" aria-hidden />
          </span>
          <span className="md:max-lg:sr-only">
            <span className="block text-body-sm leading-tight font-semibold text-white">ระบบสต็อก</span>
            <span className="block text-[12px] text-sidebar-muted">คลังกลาง · สาขา · POS</span>
          </span>
          <button
            type="button"
            aria-label="ปิดเมนู"
            onClick={() => setOpen(false)}
            className="ml-auto grid size-9 place-items-center rounded-md text-sidebar-muted hover:bg-white/10 md:hidden"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <nav aria-label="เมนูหลัก" className="flex-1 overflow-y-auto px-3 py-4">
          {nav.map(({ group, items }) => (
            <div key={group} className="mb-5">
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase md:max-lg:sr-only">
                {group}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = (item.icon && ICONS[item.icon]) || Circle;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={isActive(pathname, item.href) ? "page" : undefined}
                        title={item.label}
                        className="side-link md:max-lg:justify-center"
                      >
                        <Icon className="size-[18px] shrink-0" aria-hidden />
                        <span className="md:max-lg:sr-only">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-2 md:max-lg:justify-center">
            <Avatar name={userName} className="bg-white/10 text-white ring-white/15" />
            <div className="min-w-0 md:max-lg:sr-only">
              <p className="truncate text-table font-medium text-white">{userName}</p>
              <p className="truncate text-[12px] text-sidebar-muted">{roleLabel}</p>
            </div>
          </div>
          <form action={logout}>
            <button type="submit" title="ออกจากระบบ" className="side-link mt-1 w-full md:max-lg:justify-center">
              <LogOut className="size-[18px] shrink-0" aria-hidden />
              <span className="md:max-lg:sr-only">ออกจากระบบ</span>
            </button>
          </form>
          <Link href="/credits" className="mt-2 block px-3 text-[11px] text-sidebar-muted hover:text-white md:max-lg:sr-only">
            เครดิตรูปภาพ
          </Link>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 md:px-8">
          <button
            type="button"
            aria-label="เปิดเมนู"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-md text-ink-muted hover:bg-surface-muted md:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-table text-ink-muted">
              วันนี้ <span className="font-medium text-ink">{today}</span>
            </p>
          </div>
          {siteSwitcher}
        </header>
        <main className="page-enter mx-auto max-w-[1280px] px-4 pt-8 pb-20 md:px-8">{children}</main>
      </div>
    </div>
  );
}
