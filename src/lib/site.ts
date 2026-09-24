import "server-only";
import { cookies } from "next/headers";
import type { CurrentUser, Site } from "@/lib/auth";

export const SITE_COOKIE = "site";

/**
 * The site the user is working in: the cookie choice if still accessible, otherwise their
 * first site. `null` means "all sites" (only offered to users who can see more than one).
 */
export async function getCurrentSite(user: CurrentUser): Promise<Site | null> {
  const chosen = (await cookies()).get(SITE_COOKIE)?.value;
  if (chosen === "all" && user.sites.length > 1) return null;
  return user.sites.find((s) => s.code === chosen) ?? user.sites[0] ?? null;
}
