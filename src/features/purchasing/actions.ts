"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { errorCode, errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Empty input becomes NaN so the database rejects it as invalid_input rather than reading 0. */
const num = (form: FormData, key: string) => {
  const raw = text(form, key).replace(/,/g, "");
  return raw === "" ? Number.NaN : Number(raw);
};
/** The generated RPC types mark every argument non-null; these commands accept null where documented. */
const orNull = <T>(value: T | null | undefined) => (value ?? null) as T;

const INVALID = { error: errorMessage({ message: "invalid_input" }) };

const revalidatePo = (id?: string) => {
  revalidatePath("/purchase-orders");
  if (id) revalidatePath(`/purchase-orders/${id}`);
};

type LineInput = { item_id: string; qty: string; purchase_unit: string; unit_price_thb: string | null; note?: string };

/** Save a draft (new or revised); with intent=submit, also send it for approval. */
export async function savePurchaseOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  let lines: LineInput[];
  try {
    lines = JSON.parse(text(form, "lines") || "[]");
    if (!Array.isArray(lines)) return INVALID;
  } catch {
    return INVALID;
  }
  const id = text(form, "id") || null;

  const supabase = await createClient();
  const { data: poId, error } = await supabase.rpc("save_po", {
    p_po_id: orNull(id),
    p_site_id: text(form, "site_id"),
    p_supplier_id: text(form, "supplier_id"),
    p_reason: text(form, "reason"),
    p_expected_on: orNull(text(form, "expected_on") || null),
    p_lines: lines.map((l) => ({
      item_id: l.item_id,
      qty: String(l.qty ?? "").replace(/,/g, ""),
      purchase_unit: l.purchase_unit,
      unit_price_thb:
        l.unit_price_thb === null || String(l.unit_price_thb).trim() === ""
          ? null
          : String(l.unit_price_thb).replace(/,/g, ""),
      note: l.note ?? null,
    })),
  });
  if (error) return { error: errorMessage(error) };

  let notice = "saved";
  if (form.get("intent") === "submit") {
    const { error: submitError } = await supabase.rpc("submit_po", { p_po_id: poId });
    // The draft is saved either way; its page says why submitting failed.
    notice = submitError ? `submit_failed&error=${errorCode(submitError) ?? ""}` : "saved_submitted";
  }
  revalidatePo(poId);
  redirect(`/purchase-orders/${poId}?done=${notice}`);
}

/** Run one status command; on success reload the PO page with a notice (`done`). */
async function command(
  name: "submit_po" | "send_po" | "approve_po" | "reject_po",
  form: FormData,
  done: string,
): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id");
  const supabase = await createClient();
  const { error } =
    name === "approve_po"
      ? await supabase.rpc(name, { p_po_id: id, p_note: text(form, "note") || undefined })
      : name === "reject_po"
        ? await supabase.rpc(name, { p_po_id: id, p_reason: text(form, "reason") })
        : await supabase.rpc(name, { p_po_id: id });
  if (error) return { error: errorMessage(error) };
  revalidatePo(id);
  redirect(`/purchase-orders/${id}?done=${done}`);
}

export async function submitPurchaseOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  return command("submit_po", form, "submitted");
}

export async function approvePurchaseOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  return command("approve_po", form, "approved");
}

export async function rejectPurchaseOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  return command("reject_po", form, "rejected");
}

export async function sendPurchaseOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  return command("send_po", form, "sent");
}

// --- suppliers ---

export async function saveSupplier(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const id = text(form, "id") || null;
  const leadTime = num(form, "lead_time_days");
  if (!Number.isInteger(leadTime)) return INVALID;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_supplier", {
    p_supplier_id: orNull(id),
    p_code: text(form, "code"),
    p_name_th: text(form, "name_th"),
    p_contact: text(form, "contact"),
    p_lead_time_days: leadTime,
    p_is_active: id ? form.get("is_active") === "on" : true,
    p_reason: text(form, "reason") || undefined,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/suppliers");
  if (!id) redirect(`/suppliers/${data}?created=1`);
  revalidatePath(`/suppliers/${id}`);
  return { ok: "บันทึกข้อมูลผู้ขายแล้ว" };
}

export async function saveSupplierPrice(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supplierId = text(form, "supplier_id");
  const price = num(form, "price_thb");
  const minQty = text(form, "min_order_qty") === "" ? 0 : num(form, "min_order_qty");
  if (!Number.isFinite(price) || !Number.isFinite(minQty)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_supplier_price", {
    p_supplier_id: supplierId,
    p_item_id: text(form, "item_id"),
    p_purchase_unit: text(form, "purchase_unit"),
    p_price_thb: price,
    p_min_order_qty: minQty,
  });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${supplierId}`);
  return { ok: "บันทึกราคาแล้ว" };
}

export async function deleteSupplierPrice(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supplierId = text(form, "supplier_id");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_supplier_price", { p_price_id: text(form, "price_id") });
  if (error) return { error: errorMessage(error) };
  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${supplierId}`);
  return { ok: "ลบราคาแล้ว" };
}
