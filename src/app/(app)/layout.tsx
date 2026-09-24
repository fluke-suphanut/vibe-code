import { requireUser } from "@/lib/auth";
import { groupedNav, navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/features/settings/labels";
import { formatDate } from "@/lib/format";
import { getCurrentSite } from "@/lib/site";
import { AppShell } from "./app-shell";
import { SiteSwitcher } from "./site-switcher";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const site = await getCurrentSite(user);
  const nav = groupedNav(navFor(user.roles)).map(({ group, items }) => ({
    group,
    items: items.map(({ href, label, icon }) => ({ href, label, icon })),
  }));
  return (
    <AppShell
      nav={nav}
      userName={user.nameTh}
      roleLabel={user.roles.map((r) => ROLE_LABEL[r]).join(" · ")}
      today={formatDate(new Date())}
      siteSwitcher={<SiteSwitcher sites={user.sites} current={site?.code ?? "all"} />}
    >
      {children}
    </AppShell>
  );
}
