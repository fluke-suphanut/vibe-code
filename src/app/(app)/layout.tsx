import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { getCurrentSite } from "@/lib/site";
import { logout } from "../login/actions";
import { NavLinks } from "./nav-links";
import { SiteSwitcher } from "./site-switcher";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  return (
    <div className="min-h-screen">
      {/* Layer 1: ink top bar */}
      <header className="app-topbar sticky top-0 z-20 bg-aubergine-ink text-paper-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <Link href="/" className="font-display text-subheading text-paper-white">
            ระบบสต็อก
          </Link>
          <div className="flex flex-wrap items-center gap-6">
            <SiteSwitcher sites={user.sites} current={site?.code ?? "all"} />
            <span className="font-medium">{user.nameTh}</span>
            <form action={logout}>
              <button type="submit" className="topbar-button min-h-11 border border-paper-white/40 px-4 font-medium">
                ออกจากระบบ
              </button>
            </form>
          </div>
        </div>
        {/* Layer 2: linen navigation band */}
        <nav aria-label="เมนูหลัก" className="border-b border-hairline-mist bg-linen-card text-aubergine-ink">
          <div className="mx-auto flex max-w-[1200px] gap-x-8 overflow-x-auto px-4 font-medium md:px-8">
            <NavLinks items={navFor(user.roles).map(({ href, label }) => ({ href, label }))} />
          </div>
        </nav>
      </header>
      {/* Layer 3: parchment page */}
      <main className="page-enter mx-auto max-w-[1200px] px-4 pt-12 pb-24 md:px-8">{children}</main>
    </div>
  );
}
