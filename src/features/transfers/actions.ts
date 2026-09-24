"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Thousands separators are dropped; an empty field stays empty so the database rejects it. */
const qtyText = (form: FormData, key: string) => text(form, key).replace(/,/g, "");
/** The generated RPC types mark every argument non-null; these commands accept null where documented. */
const orNull = <T>(value: T | null | undefined) => (value ?? null) as T;

const INVALID = { error: errorMessage({ message: "invalid_input" }) };

const revalidateAll = (...paths: string[]) => {
  revalidatePath("/transfers");
  revalidatePath("/stock");
  for (const p of paths) revalidatePath(p);
};

/** Item ids posted as a JSON array in the hidden `items` field. */
function itemIds(form: FormData): string[] | null {
  try {
    const ids = JSON.parse(text(form, "items") || "[]");
    return Array.isArray(ids) && ids.every((x) => typeof x === "string") ? ids : null;
  } catch {
    return null;
  }
}

type RequestLineInput = { item_id: string; qty: string; unit: string };

export async function submitRequest(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  let lines: RequestLineInput[];
  try {
    lines = JSON.parse(text(form, "lines") || "[]");
    if (!Array.isArray(lines)) return INVALID;
  } catch {
    return INVALID;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_replenishment_request", {
    p_site_id: text(form, "site_id"),
    p_lines: lines.map((l) => ({
      item_id: l.item_id,
      qty: String(l.qty ?? "").replace(/,/g, ""),
      unit: l.unit || null,
    })),
    p_note: orNull(text(form, "note") || null),
    p_needed_on: orNull(text(form, "needed_on") || null),
    p_idempotency_key: text(form, "idempotency_key"),
  });
  if (error) return { error: errorMessage(error) };
  const { request_id } = data as { request_id: string };
  revalidateAll();
  redirect(`/transfers/requests/${request_id}?done=submitted`);
}

export async function approveRequest(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const ids = itemIds(form);
  if (!ids) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_replenishment_request", {
    p_request_id: id,
    p_lines: ids.map((itemId) => ({ item_id: itemId, qty_approved: qtyText(form, `qty_${itemId}`) })),
    p_note: orNull(text(form, "note") || null),
  });
  if (error) return { error: errorMessage(error) };
  revalidateAll(`/transfers/requests/${id}`);
  redirect(`/transfers/requests/${id}?done=approved`);
}

export async function rejectRequest(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_replenishment_request", {
    p_request_id: id,
    p_reason: text(form, "reason"),
  });
  if (error) return { error: errorMessage(error) };
  revalidateAll(`/transfers/requests/${id}`);
  redirect(`/transfers/requests/${id}?done=rejected`);
}

/** Ship an approved request. The key is fixed per request, so a double click ships once. */
export async function shipRequest(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ship_transfer", {
    p_request_id: id,
    p_idempotency_key: `SHIP-${text(form, "code")}`,
  });
  if (error) return { error: errorMessage(error) };
  const { transfer_id } = data as { transfer_id: string };
  revalidateAll(`/transfers/requests/${id}`);
  redirect(`/transfers/shipments/${transfer_id}?done=shipped`);
}

/** Confirm what arrived. The key is fixed per transfer, so a double click receives once. */
export async function receiveShipment(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const ids = itemIds(form);
  if (!ids) return INVALID;
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_transfer", {
    p_transfer_id: id,
    p_lines: ids.map((itemId) => ({
      item_id: itemId,
      qty_received: qtyText(form, `qty_${itemId}`),
      note: text(form, `note_${itemId}`) || null,
      location_id: text(form, `location_${itemId}`) || null,
    })),
    p_idempotency_key: `RECV-${text(form, "code")}`,
    p_note: orNull(text(form, "note") || null),
  });
  if (error) return { error: errorMessage(error) };
  revalidateAll(`/transfers/shipments/${id}`, "/transfers/discrepancies");
  redirect(`/transfers/shipments/${id}?done=received`);
}

export async function resolveDiscrepancy(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_transfer_discrepancy", {
    p_discrepancy_id: text(form, "id"),
    p_resolution: text(form, "resolution"),
  });
  if (error) return { error: errorMessage(error) };
  revalidateAll("/transfers/discrepancies");
  const transferId = text(form, "transfer_id");
  if (transferId) revalidatePath(`/transfers/shipments/${transferId}`);
  return { ok: "ปิดการสอบสวนแล้ว" };
}
