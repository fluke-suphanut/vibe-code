import "server-only";
import type { Tables } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";

export type ItemUnit = Pick<Tables<"item_units">, "id" | "unit" | "to_base">;
export type ItemWithUnits = Tables<"items"> & { item_units: ItemUnit[] };

const SELECT = "*, item_units(id, unit, to_base)";

const sortUnits = (item: ItemWithUnits): ItemWithUnits => ({
  ...item,
  item_units: [...item.item_units].sort((a, b) => a.to_base - b.to_base || a.unit.localeCompare(b.unit, "th")),
});

/** All items with their unit conversions, ordered by category then code (RLS: any signed-in user). */
export async function listItems(): Promise<ItemWithUnits[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("items").select(SELECT).order("category").order("code");
  if (error) throw error;
  return (data ?? []).map(sortUnits);
}

export async function getItem(id: string): Promise<ItemWithUnits | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("items").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? sortUnits(data) : null;
}

/** Case-insensitive match on name, code or a unit label; `category` must match exactly when given. */
export function filterItems(items: ItemWithUnits[], { q, category }: { q?: string; category?: string }) {
  const needle = q?.trim().toLocaleLowerCase("th") ?? "";
  return items.filter(
    (i) =>
      (!category || i.category === category) &&
      (!needle ||
        i.name_th.toLocaleLowerCase("th").includes(needle) ||
        i.code.toLocaleLowerCase("th").includes(needle) ||
        i.item_units.some((u) => u.unit.toLocaleLowerCase("th").includes(needle))),
  );
}

export const categoriesOf = (items: ItemWithUnits[]) =>
  [...new Set(items.map((i) => i.category))].sort((a, b) => a.localeCompare(b, "th"));
