import "server-only";
import type { AppRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Reads for the settings screens. They run as the signed-in user; RLS lets an admin see every
// site, location, user and audit row.

export type SiteRow = {
  id: string;
  code: string;
  type: "central" | "branch";
  name_th: string;
  timezone: string;
  is_pilot: boolean;
  is_active: boolean;
};
export type LocationRow = { id: string; site_id: string; code: string; name_th: string; is_active: boolean };
export type UserRow = {
  id: string;
  code: string | null;
  email: string;
  name_th: string;
  all_sites: boolean;
  is_active: boolean;
  roles: AppRole[];
  siteIds: string[];
};
export type AuditRow = {
  id: number;
  at: string;
  action: string;
  entity: string;
  entity_id: string | null;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  actor: { name_th: string; code: string | null } | null;
};

const SITE_COLUMNS = "id, code, type, name_th, timezone, is_pilot, is_active";
const LOCATION_COLUMNS = "id, site_id, code, name_th, is_active";

export async function listSites(): Promise<(SiteRow & { locations: LocationRow[] })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sites")
    .select(`${SITE_COLUMNS}, locations (${LOCATION_COLUMNS})`)
    .order("type")
    .order("code");
  if (error) throw error;
  return data;
}

export async function getSiteByCode(code: string): Promise<(SiteRow & { locations: LocationRow[] }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sites")
    .select(`${SITE_COLUMNS}, locations (${LOCATION_COLUMNS})`)
    .eq("code", code)
    .order("code", { referencedTable: "locations" })
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getLocationByCode(code: string): Promise<(LocationRow & { site: SiteRow }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("locations")
    .select(`${LOCATION_COLUMNS}, site:sites!inner (${SITE_COLUMNS})`)
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  return data;
}

type RawUser = Omit<UserRow, "roles" | "siteIds"> & {
  user_roles: { role: AppRole }[];
  user_sites: { site_id: string }[];
};
const toUser = (u: RawUser): UserRow => {
  const { user_roles, user_sites, ...rest } = u;
  return { ...rest, roles: user_roles.map((r) => r.role), siteIds: user_sites.map((s) => s.site_id) };
};
const USER_COLUMNS = "id, code, email, name_th, all_sites, is_active, user_roles (role), user_sites (site_id)";

export async function listUsers(): Promise<UserRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_users").select(USER_COLUMNS).order("name_th");
  if (error) throw error;
  return data.map(toUser);
}

export async function getUser(id: string): Promise<UserRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_users").select(USER_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data && toUser(data);
}

export const SETTINGS_ENTITIES = ["site", "location", "app_user"] as const;
export type SettingsEntity = (typeof SETTINGS_ENTITIES)[number];

/** Settings change history, newest first; optionally for one entity type or one record. */
export async function listAudit(filter: { entity?: SettingsEntity; entityIds?: string[]; limit?: number } = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, at, action, entity, entity_id, reason, before, after, actor:app_users (name_th, code)")
    .in("entity", filter.entity ? [filter.entity] : [...SETTINGS_ENTITIES])
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(filter.limit ?? 200);
  if (filter.entityIds) query = query.in("entity_id", filter.entityIds);
  const { data, error } = await query;
  if (error) throw error;
  return data as AuditRow[];
}
