import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AppRole =
  "admin" | "purchasing_manager" | "approver" | "warehouse_staff" | "branch_manager" | "branch_staff" | "executive";

export type Site = { id: string; code: string; type: "central" | "branch"; name_th: string };

export type CurrentUser = {
  id: string;
  code: string | null;
  email: string;
  nameTh: string;
  roles: AppRole[];
  /** Sites this user may act on or view, as RLS sees them. */
  sites: Site[];
};

/** The signed-in user with roles and accessible sites, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: user }, { data: roles }, { data: sites }] = await Promise.all([
    supabase.from("app_users").select("id, code, email, name_th, is_active").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("sites").select("id, code, type, name_th").eq("is_active", true).order("type").order("code"),
  ]);
  if (!user || !user.is_active) return null;

  return {
    id: user.id,
    code: user.code,
    email: user.email,
    nameTh: user.name_th,
    roles: (roles ?? []).map((r) => r.role as AppRole),
    sites: (sites ?? []) as Site[],
  };
});

/** For pages and actions: the current user, redirecting to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function hasAnyRole(user: Pick<CurrentUser, "roles">, roles: readonly AppRole[]): boolean {
  return user.roles.some((r) => roles.includes(r));
}
