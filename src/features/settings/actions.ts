"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasAnyRole, requireUser, type AppRole } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ROLES } from "./labels";

// Settings mutations. Each calls one admin command function; the database enforces the admin
// role and writes the audit row. The early role check only avoids a pointless round trip, except
// in createUser, where it guards the service-role Auth call that has to happen first.

export type FormState = { error?: string; ok?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const flag = (form: FormData, key: string) => form.get(key) === "on";
const FORBIDDEN: FormState = { error: errorMessage({ message: "forbidden" }) };

async function adminOrNull() {
  const user = await requireUser();
  return hasAnyRole(user, ["admin"]) ? user : null;
}

function settingsChanged() {
  revalidatePath("/settings", "layout");
}

// ---------------------------------------------------------------------------
// Sites
// ---------------------------------------------------------------------------

export async function createSite(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_site", {
    p_code: text(form, "code"),
    p_type: text(form, "type") === "central" ? "central" : "branch",
    p_name_th: text(form, "name_th"),
    p_timezone: text(form, "timezone"),
    p_is_pilot: flag(form, "is_pilot"),
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  return { ok: "เพิ่ม site แล้ว" };
}

export async function updateSite(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_site", {
    p_site_id: text(form, "id"),
    p_name_th: text(form, "name_th"),
    p_timezone: text(form, "timezone"),
    p_is_pilot: flag(form, "is_pilot"),
    p_is_active: flag(form, "is_active"),
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  return { ok: "บันทึกแล้ว" };
}

export async function deleteSite(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_site", { p_site_id: text(form, "id"), p_reason: text(form, "reason") });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  redirect("/settings/sites");
}

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export async function createLocation(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_location", {
    p_site_id: text(form, "site_id"),
    p_code: text(form, "code"),
    p_name_th: text(form, "name_th"),
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  return { ok: "เพิ่มจุดเก็บแล้ว" };
}

export async function updateLocation(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_location", {
    p_location_id: text(form, "id"),
    p_name_th: text(form, "name_th"),
    p_is_active: flag(form, "is_active"),
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  return { ok: "บันทึกแล้ว" };
}

export async function deleteLocation(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_location", {
    p_location_id: text(form, "id"),
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  settingsChanged();
  redirect(`/settings/sites/${encodeURIComponent(text(form, "site_code"))}`);
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

function access(form: FormData) {
  const roles = form.getAll("roles").map(String).filter((r): r is AppRole => ROLES.includes(r as AppRole));
  const allSites = flag(form, "all_sites");
  const siteIds = allSites ? [] : form.getAll("sites").map(String);
  return { roles, allSites, siteIds };
}

const code = (c: string) => ({ message: c });

/**
 * Creates the Auth account with an initial password (service role), then the profile, roles and
 * sites through `create_app_user` as the admin. If the profile is refused, the Auth account is
 * removed again so no orphan login remains.
 */
export async function createUser(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const nameTh = text(form, "name_th");
  const reason = text(form, "reason");
  const { roles, allSites, siteIds } = access(form);

  // Validate what can be checked before an Auth account exists; the database re-checks all of it.
  if (!nameTh) return { error: errorMessage(code("name_required")) };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: errorMessage(code("invalid_input")) };
  if (password.length < 8) return { error: errorMessage(code("password_too_short")) };
  if (!roles.length) return { error: errorMessage(code("roles_required")) };
  if (!allSites && !siteIds.length) return { error: errorMessage(code("sites_required")) };
  if (!reason) return { error: errorMessage(code("reason_required")) };

  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (authError || !created.user) {
    const taken = /already|exists|registered/i.test(authError?.message ?? "");
    return { error: errorMessage(code(taken ? "email_taken" : "invalid_input")) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_app_user", {
    p_user_id: created.user.id,
    p_email: email,
    p_name_th: nameTh,
    p_code: text(form, "code"),
    p_roles: roles,
    p_all_sites: allSites,
    p_site_ids: siteIds,
    p_reason: reason,
  });
  if (error) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: errorMessage(error) };
  }
  settingsChanged();
  redirect(`/settings/users/${created.user.id}?created=1`);
}

/** Saves profile, roles and sites; deactivating also blocks the Auth login (and reactivating lifts it). */
export async function updateUser(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await adminOrNull())) return FORBIDDEN;
  const id = text(form, "id");
  const isActive = flag(form, "is_active");
  const { roles, allSites, siteIds } = access(form);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_app_user", {
    p_user_id: id,
    p_name_th: text(form, "name_th"),
    p_roles: roles,
    p_all_sites: allSites,
    p_site_ids: siteIds,
    p_is_active: isActive,
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };

  if (text(form, "was_active") !== String(isActive)) {
    await createAdminClient().auth.admin.updateUserById(id, { ban_duration: isActive ? "none" : "876000h" });
  }
  settingsChanged();
  return { ok: "บันทึกแล้ว" };
}
