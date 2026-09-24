"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { Json } from "@/lib/db/types";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { bangkokLocalToIso } from "./labels";

/** `savedAt` changes on every successful save, so editors holding rows in client state can reset. */
export type ActionState = { error?: string; ok?: string; savedAt?: number };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** The audit reason; the database requires it when an existing option, menu or mapping changes. */
const reasonOf = (form: FormData) => text(form, "reason") || undefined;
const INVALID = { error: errorMessage({ message: "invalid_input" }) };

/** Empty input becomes NaN so it is rejected rather than read as 0. */
const num = (raw: unknown) => {
  const s = String(raw ?? "").replace(/,/g, "").trim();
  return s === "" ? Number.NaN : Number(s);
};

/** Parse a JSON list field sent by the ingredient/adjustment editors; null when malformed. */
function jsonList(form: FormData, key: string): Record<string, unknown>[] | null {
  try {
    const value: unknown = JSON.parse(text(form, key) || "[]");
    return Array.isArray(value) && value.every((v) => v && typeof v === "object")
      ? (value as Record<string, unknown>[])
      : null;
  } catch {
    return null;
  }
}

/** `[{item, qty, unit}]` with numeric qty, as create/update_recipe_version expect. */
function ingredientsOf(form: FormData): Json | null {
  const rows = jsonList(form, "ingredients");
  if (!rows) return null;
  const out = rows
    .filter((r) => String(r.item ?? "") !== "")
    .map((r) => ({ item: String(r.item), qty: num(r.qty), unit: String(r.unit ?? "") }));
  return out.every((r) => Number.isFinite(r.qty)) ? out : null;
}

/** `[{type, item, qty, unit} | {type, item} | {type, from, to}]`, as save_recipe_option expects. */
function adjustmentsOf(form: FormData): Json | null {
  const rows = jsonList(form, "adjustments");
  if (!rows) return null;
  const out = rows
    .filter((r) => String(r.item ?? "") !== "")
    .map((r) => {
      const item = String(r.item);
      if (r.type === "add") return { type: "add", item, qty: num(r.qty), unit: String(r.unit ?? "") };
      if (r.type === "replace") return { type: "replace", from: item, to: String(r.to ?? "") || null };
      return { type: String(r.type), item };
    });
  return out.every((r) => !("qty" in r) || Number.isFinite(r.qty)) ? out : null;
}

export async function createRecipe(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_recipe", {
    p_code: text(form, "code"),
    p_name_th: text(form, "name_th"),
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes");
  redirect(`/recipes/${id}?created=1`);
}

export async function createRecipeVersion(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const recipeId = text(form, "recipe_id");
  const at = bangkokLocalToIso(text(form, "effective_from"));
  const ingredients = ingredientsOf(form);
  if (!at || !ingredients) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_recipe_version", {
    p_recipe_id: recipeId,
    p_effective_from: at,
    p_ingredients: ingredients,
    p_change_reason: text(form, "change_reason") || undefined,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${recipeId}`);
  return { ok: "สร้างเวอร์ชันใหม่แล้ว", savedAt: Date.now() };
}

export async function updateRecipeVersion(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const recipeId = text(form, "recipe_id");
  const at = bangkokLocalToIso(text(form, "effective_from"));
  const ingredients = ingredientsOf(form);
  if (!at || !ingredients) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_recipe_version", {
    p_version_id: text(form, "version_id"),
    p_effective_from: at,
    p_ingredients: ingredients,
    p_change_reason: text(form, "change_reason") || undefined,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${recipeId}`);
  return { ok: "บันทึกเวอร์ชันที่รอเริ่มใช้แล้ว", savedAt: Date.now() };
}

export async function saveRecipeOption(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const recipeId = text(form, "recipe_id");
  const adjustments = adjustmentsOf(form);
  const price = num(form.get("price_thb") || "0");
  if (!adjustments || !Number.isFinite(price)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_recipe_option", {
    p_recipe_id: recipeId,
    p_pos_option_code: text(form, "pos_option_code"),
    p_name_th: text(form, "name_th"),
    p_price_thb: price,
    p_adjustments: adjustments,
    p_reason: reasonOf(form),
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${recipeId}`);
  return { ok: "บันทึกตัวเลือกแล้ว", savedAt: Date.now() };
}

export async function deleteRecipeOption(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const recipeId = text(form, "recipe_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_recipe_option", {
    p_option_id: text(form, "option_id"),
    p_reason: reasonOf(form),
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${recipeId}`);
  return { ok: "ลบตัวเลือกแล้ว" };
}

export async function savePosMenu(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const priceRaw = text(form, "price_thb");
  const price = priceRaw === "" ? undefined : num(priceRaw);
  if (price !== undefined && !Number.isFinite(price)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_pos_menu", {
    p_pos_menu_code: text(form, "pos_menu_code"),
    p_name_th: text(form, "name_th"),
    p_price_thb: price as number,
    p_recipe_id: (text(form, "recipe_id") || null) as string,
    p_reason: reasonOf(form),
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes", "layout");
  return { ok: "บันทึกเมนู POS แล้ว" };
}

export async function mapMenu(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("map_menu", {
    p_pos_menu_code: text(form, "pos_menu_code"),
    // null unmaps the menu; the generated type does not model nullable arguments.
    p_recipe_id: (text(form, "recipe_id") || null) as string,
    p_reason: reasonOf(form),
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/recipes", "layout");
  return { ok: text(form, "recipe_id") ? "จับคู่สูตรแล้ว" : "ยกเลิกการจับคู่แล้ว" };
}
