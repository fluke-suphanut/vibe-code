"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { Database } from "@/lib/db/types";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { BASE_UNITS, type BaseUnit } from "@/lib/units";
import { LOT_POLICIES, STORAGE_TYPES, type LotPolicy, type StorageType } from "./labels";

export type ActionState = { error?: string; ok?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Empty input becomes NaN so the database rejects it as invalid_input rather than reading 0. */
const num = (form: FormData, key: string) => {
  const raw = text(form, key).replace(/,/g, "");
  return raw === "" ? Number.NaN : Number(raw);
};
const oneOf = <T extends string>(values: readonly T[], value: string) =>
  (values as readonly string[]).includes(value) ? (value as T) : undefined;

const INVALID = { error: errorMessage({ message: "invalid_input" }) };

function itemFields(form: FormData) {
  const fields = {
    p_name_th: text(form, "name_th"),
    p_category: text(form, "category"),
    p_lot_policy: oneOf<LotPolicy>(LOT_POLICIES, text(form, "lot_policy")),
    p_storage: oneOf<StorageType>(STORAGE_TYPES, text(form, "storage")),
    p_shelf_life_days: num(form, "shelf_life_days"),
    p_reorder_point_central: num(form, "reorder_point_central"),
    p_reorder_point_branch: num(form, "reorder_point_branch"),
  };
  const numbersOk = [fields.p_shelf_life_days, fields.p_reorder_point_central, fields.p_reorder_point_branch].every(
    Number.isFinite,
  );
  if (!fields.p_lot_policy || !fields.p_storage || !numbersOk) return null;
  return fields as typeof fields & { p_lot_policy: LotPolicy; p_storage: StorageType };
}

export async function createItem(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const fields = itemFields(form);
  const baseUnit = oneOf<BaseUnit>(BASE_UNITS, text(form, "base_unit"));
  if (!fields || !baseUnit) return INVALID;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_item", {
    ...fields,
    p_code: text(form, "code"),
    p_base_unit: baseUnit,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/items");
  redirect(`/items/${id}?created=1`);
}

export async function updateItem(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const fields = itemFields(form);
  if (!fields) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_item", {
    ...fields,
    p_item_id: id,
    p_is_active: form.get("is_active") === "on",
    p_reason: text(form, "reason") || undefined,
  } satisfies Database["public"]["Functions"]["update_item"]["Args"]);
  if (error) return { error: errorMessage(error) };
  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  return { ok: "บันทึกข้อมูลวัตถุดิบแล้ว" };
}

export async function saveItemUnit(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "item_id");
  const toBase = num(form, "to_base");
  if (!Number.isFinite(toBase)) return { error: errorMessage({ message: "invalid_conversion" }) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_item_unit", {
    p_item_id: id,
    p_unit: text(form, "unit"),
    p_to_base: toBase,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  return { ok: "บันทึกหน่วยแปลงแล้ว" };
}

export async function deleteItemUnit(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "item_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_item_unit", { p_item_id: id, p_unit: text(form, "unit") });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  return { ok: "ลบหน่วยแปลงแล้ว" };
}
