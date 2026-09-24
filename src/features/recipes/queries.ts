import "server-only";
import type { Database } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";

type Item = { code: string; name_th: string; base_unit: BaseUnit };

export type Ingredient = { id: string; qty: number; entered_qty: number; entered_unit: string; item: Item };
export type RecipeVersion = {
  id: string;
  version: number;
  effective_from: string;
  change_reason: string | null;
  created_at: string;
  ingredients: Ingredient[];
};
export type Adjustment = {
  position: number;
  type: Database["public"]["Enums"]["recipe_adjustment_type"];
  qty: number | null;
  entered_qty: number | null;
  entered_unit: string | null;
  item: Item;
  replace: Item | null;
};
export type RecipeOption = {
  id: string;
  pos_option_code: string;
  name_th: string;
  price_thb: number;
  adjustments: Adjustment[];
};
export type PosMenu = {
  id: string;
  pos_menu_code: string;
  name_th: string;
  price_thb: number | null;
  recipe: { id: string; code: string; name_th: string } | null;
};
export type Recipe = {
  id: string;
  code: string;
  name_th: string;
  versions: RecipeVersion[];
  options: RecipeOption[];
  menus: Pick<PosMenu, "id" | "pos_menu_code" | "name_th" | "price_thb">[];
};

const ITEM = "code, name_th, base_unit";
const SELECT = `id, code, name_th,
  versions:recipe_versions(id, version, effective_from, change_reason, created_at,
    ingredients:recipe_ingredients(id, qty, entered_qty, entered_unit, item:items(${ITEM}))),
  options:recipe_options(id, pos_option_code, name_th, price_thb,
    adjustments:recipe_option_adjustments(position, type, qty, entered_qty, entered_unit,
      item:items!recipe_option_adjustments_item_id_fkey(${ITEM}),
      replace:items!recipe_option_adjustments_replace_item_id_fkey(${ITEM}))),
  menus:pos_menus(id, pos_menu_code, name_th, price_thb)`;

function sortRecipe(r: Recipe): Recipe {
  return {
    ...r,
    versions: [...r.versions]
      .sort((a, b) => b.version - a.version)
      .map((v) => ({ ...v, ingredients: [...v.ingredients].sort((a, b) => a.item.code.localeCompare(b.item.code)) })),
    options: [...r.options]
      .sort((a, b) => a.pos_option_code.localeCompare(b.pos_option_code))
      .map((o) => ({ ...o, adjustments: [...o.adjustments].sort((a, b) => a.position - b.position) })),
    menus: [...r.menus].sort((a, b) => a.pos_menu_code.localeCompare(b.pos_menu_code)),
  };
}

/** Every recipe with versions, options and mapped POS menus (RLS: any signed-in user). */
export async function listRecipes(): Promise<Recipe[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("recipes").select(SELECT).order("code");
  if (error) throw error;
  return (data as unknown as Recipe[]).map(sortRecipe);
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("recipes").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? sortRecipe(data as unknown as Recipe) : null;
}

/** POS menus, unmapped first, then by code. */
export async function listMenus(): Promise<PosMenu[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pos_menus")
    .select("id, pos_menu_code, name_th, price_thb, recipe:recipes(id, code, name_th)")
    .order("pos_menu_code");
  if (error) throw error;
  return [...(data as unknown as PosMenu[])].sort((a, b) => Number(!!a.recipe) - Number(!!b.recipe));
}

export type PickerItem = Item & { units: { unit: string; to_base: number }[] };

/** Active items with their units, for ingredient pickers. */
export async function listPickerItems(): Promise<PickerItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .select("code, name_th, base_unit, units:item_units(unit, to_base)")
    .eq("is_active", true)
    .order("name_th");
  if (error) throw error;
  return (data ?? []).map((i) => ({
    ...i,
    base_unit: i.base_unit as BaseUnit,
    units: [...i.units].sort((a, b) => a.to_base - b.to_base),
  }));
}

export type ExplodeResult =
  | { ok: true; rows: Database["public"]["Functions"]["explode_menu"]["Returns"] }
  | { ok: false; error: { message: string; code?: string } };

/** Base-unit ingredients for a sold menu at a time, through the database's explode_menu. */
export async function explodeMenu(menu: string, options: string[], qty: number, at: string): Promise<ExplodeResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("explode_menu", {
    p_menu_code: menu,
    p_option_codes: options,
    p_qty: qty,
    p_at: at,
  });
  if (error) return { ok: false, error };
  return { ok: true, rows: data ?? [] };
}
