import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { getCurrentSite } from "@/lib/site";
import { logout } from "../login/actions";
import { SiteSwitcher } from "./site-switcher";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 py-6">
        <Link href="/" className="font-display text-subheading">
          ระบบสต็อก
        </Link>
        <div className="flex flex-wrap items-center gap-6">
          <SiteSwitcher sites={user.sites} current={site?.code ?? "all"} />
          <span className="font-medium">{user.nameTh}</span>
          <form action={logout}>
            <button type="submit" className="min-h-11 font-medium underline-offset-4 hover:underline">
              ออกจากระบบ
            </button>
          </form>
        </div>
      </header>
      <nav aria-label="เมนูหลัก" className="mb-12 flex flex-wrap gap-x-8 gap-y-2 font-medium">
        {navFor(user.roles).map((item) => (
          <Link key={item.href} href={item.href} className="py-2">
            {item.label}
          </Link>
        ))}
      </nav>
      <main className="pb-24">{children}</main>
    </div>
  );
}
