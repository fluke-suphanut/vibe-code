import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { BaseUnit } from "@/lib/units";
import type { DiscrepancyStatus, RequestStatus, TransferStatus } from "./labels";

// Reads for the replenishment screens, all under RLS: a branch sees its own requests and
// transfers, the warehouse (and all-sites users) every branch's. Quantities are numeric, so they
// are selected as text and kept as exact decimal strings to the screen (as the stock screens do).

type ItemRef = { code: string; name_th: string; base_unit: BaseUnit };

export type RequestLine = {
  id: string;
  line_no: number;
  item_id: string;
  qty_requested: string;
  qty_approved: string | null;
  note: string | null;
  item: ItemRef;
};

export type Request = {
  id: string;
  code: string;
  site_id: string;
  from_site_id: string;
  status: RequestStatus;
  note: string | null;
  needed_on: string | null;
  requested_by: string;
  requested_at: string;
  approved_by: string | null;
  approved_at: string | null;
  approval_note: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  lines: RequestLine[];
  transfer: { id: string; code: string; status: TransferStatus } | null;
};

export type TransferPick = {
  id: string;
  pick_no: number;
  source_lot_code: string;
  source_location_code: string;
  expires_on: string;
  qty: string;
  qty_received: string | null;
  dest_lot_id: string | null;
  dest_lot: { code: string; location: { code: string; name_th: string } | null } | null;
};

export type TransferLine = {
  id: string;
  line_no: number;
  item_id: string;
  qty_shipped: string;
  qty_received: string | null;
  receive_note: string | null;
  item: ItemRef;
  picks: TransferPick[];
};

export type Discrepancy = {
  id: string;
  transfer_id: string;
  item_id: string;
  qty_shipped: string;
  qty_received: string;
  qty_diff: string;
  value_thb: string;
  status: DiscrepancyStatus;
  note: string;
  reported_by: string;
  reported_at: string;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution: string | null;
  item: ItemRef;
  transfer: { id: string; code: string; to_site_id: string; from_site_id: string } | null;
};

export type Transfer = {
  id: string;
  code: string;
  request_id: string;
  from_site_id: string;
  to_site_id: string;
  status: TransferStatus;
  shipped_by: string;
  shipped_at: string;
  received_by: string | null;
  received_at: string | null;
  receive_note: string | null;
  request: { id: string; code: string } | null;
  lines: TransferLine[];
  discrepancies: Omit<Discrepancy, "item" | "transfer">[];
};

export type PickPreviewRow = {
  line_no: number;
  item_id: string;
  item_code: string;
  qty_required: string;
  pick_no: number | null;
  lot_id: string | null;
  lot_code: string | null;
  location_code: string | null;
  expires_on: string | null;
  qty: string | null;
  usable_qty: string;
  is_short: boolean;
};

const ITEM = "item:items(code, name_th, base_unit)";
const REQUEST_SELECT = `id, code, site_id, from_site_id, status, note, needed_on, requested_by, requested_at,
  approved_by, approved_at, approval_note, rejected_by, rejected_at, rejection_reason,
  lines:replenishment_request_lines(id, line_no, item_id, qty_requested::text, qty_approved::text, note, ${ITEM}),
  transfer:transfers(id, code, status)`;
const DISCREPANCY_COLUMNS = `id, transfer_id, item_id, qty_shipped::text, qty_received::text, qty_diff::text, value_thb::text,
  status, note, reported_by, reported_at, resolved_by, resolved_at, resolution`;
const TRANSFER_SELECT = `id, code, request_id, from_site_id, to_site_id, status, shipped_by, shipped_at, received_by,
  received_at, receive_note,
  request:replenishment_requests(id, code),
  lines:transfer_lines(id, line_no, item_id, qty_shipped::text, qty_received::text, receive_note, ${ITEM},
    picks:transfer_lot_picks(id, pick_no, source_lot_code, source_location_code, expires_on, qty::text,
      qty_received::text, dest_lot_id, dest_lot:lots!transfer_lot_picks_dest_lot_id_fkey(code, location:locations(code, name_th)))),
  discrepancies:transfer_discrepancies(${DISCREPANCY_COLUMNS})`;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
const byLineNo = <T extends { line_no: number }>(a: T, b: T) => a.line_no - b.line_no;

const sortRequest = (r: Request): Request => ({ ...r, lines: [...r.lines].sort(byLineNo) });
const sortTransfer = (t: Transfer): Transfer => ({
  ...t,
  lines: [...t.lines].sort(byLineNo).map((l) => ({ ...l, picks: [...l.picks].sort((a, b) => a.pick_no - b.pick_no) })),
});

/** Requests the caller can see, newest first. */
export async function listRequests(): Promise<Request[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("replenishment_requests")
    .select(REQUEST_SELECT)
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as Request[]).map(sortRequest);
}

export async function getRequest(id: string): Promise<Request | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("replenishment_requests").select(REQUEST_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? sortRequest(data as unknown as Request) : null;
}

export async function getTransfer(id: string): Promise<Transfer | null> {
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("transfers").select(TRANSFER_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? sortTransfer(data as unknown as Transfer) : null;
}

export async function listDiscrepancies(): Promise<Discrepancy[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transfer_discrepancies")
    .select(`${DISCREPANCY_COLUMNS}, ${ITEM}, transfer:transfers(id, code, to_site_id, from_site_id)`)
    .order("reported_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as Discrepancy[];
}

/** The lots ship_transfer would pick now (warehouse only). */
export async function pickPreview(requestId: string): Promise<PickPreviewRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("transfer_pick_preview", { p_request_id: requestId })
    .select("line_no, item_id, item_code, qty_required::text, pick_no, lot_id, lot_code, location_code, expires_on, qty::text, usable_qty::text, is_short");
  if (error) throw error;
  return (data ?? []) as unknown as PickPreviewRow[];
}

/** Names of the people and sites on the documents the caller can see. */
export async function directory(): Promise<{ user: (id: string | null) => string; site: (id: string) => string }> {
  const supabase = await createClient();
  const [{ data: users, error: e1 }, { data: sites, error: e2 }] = await Promise.all([
    supabase.rpc("transfer_actor_names"),
    supabase.rpc("transfer_site_names"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const userNames = new Map((users ?? []).map((u) => [u.user_id, u.name_th]));
  const siteNames = new Map((sites ?? []).map((s) => [s.site_id, s.name_th]));
  return {
    user: (id) => (id ? (userNames.get(id) ?? "—") : "—"),
    site: (id) => siteNames.get(id) ?? "—",
  };
}

export type FormItem = {
  id: string;
  code: string;
  name_th: string;
  base_unit: BaseUnit;
  units: { unit: string; to_base: number }[];
};

/** Active items with their unit conversions, for the request form. */
export async function requestFormItems(): Promise<FormItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("items")
    .select("id, code, name_th, base_unit, is_active, item_units(unit, to_base)")
    .eq("is_active", true)
    .order("name_th");
  if (error) throw error;
  return (data ?? [])
    .map((i) => ({
      id: i.id,
      code: i.code,
      name_th: i.name_th,
      base_unit: i.base_unit as BaseUnit,
      units: [...i.item_units].sort((a, b) => a.to_base - b.to_base),
    }))
    .sort((a, b) => a.name_th.localeCompare(b.name_th, "th"));
}

/** Active storage locations of a site (the branch picks where received stock goes). */
export async function siteLocations(siteId: string): Promise<{ id: string; code: string; name_th: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("locations")
    .select("id, code, name_th")
    .eq("site_id", siteId)
    .eq("is_active", true)
    .order("code");
  if (error) throw error;
  return data ?? [];
}
