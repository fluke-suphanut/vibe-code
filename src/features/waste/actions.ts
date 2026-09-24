"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { errorCode, errorMessage } from "@/lib/errors";
import { formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { isWasteType } from "./labels";

export type WasteActionState = { error?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Empty input becomes NaN so the database rejects it as invalid_input rather than reading 0. */
const num = (form: FormData, key: string) => {
  const raw = text(form, key).replace(/,/g, "");
  return raw === "" ? Number.NaN : Number(raw);
};

/** Record waste from one lot through public.record_waste, then show it in the waste list. */
export async function recordWaste(_prev: WasteActionState, form: FormData): Promise<WasteActionState> {
  await requireUser();
  const wasteType = text(form, "waste_type");
  const qty = num(form, "qty");
  if (!isWasteType(wasteType) || !Number.isFinite(qty)) return { error: errorMessage({ message: "invalid_input" }) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_waste", {
    p_lot_id: text(form, "lot_id"),
    p_qty: qty,
    p_unit: text(form, "unit") || undefined,
    p_waste_type: wasteType,
    p_reason: text(form, "reason"),
    p_evidence: text(form, "evidence") || undefined,
    // One key per form visit: a double submit replays the same record instead of wasting twice.
    p_idempotency_key: text(form, "idempotency_key"),
  });
  if (error) {
    if (errorCode(error) === "insufficient_stock") {
      let available: string | undefined;
      try {
        available = String(JSON.parse(error.details ?? "{}").available ?? "");
      } catch {}
      const unit = text(form, "base_unit");
      return {
        error: available
          ? `บันทึกเกินยอดคงเหลือของล็อต บันทึกได้สูงสุด ${formatQty(available, unit)}`
          : errorMessage(error),
      };
    }
    return { error: errorMessage(error) };
  }

  const code = (data as { code?: string } | null)?.code ?? "";
  revalidatePath("/waste");
  revalidatePath("/stock");
  redirect(`/waste?recorded=${encodeURIComponent(code)}`);
}
