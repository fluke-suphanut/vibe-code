#!/usr/bin/env node
// Validates mock-data: unique codes, every cross-reference resolves, and the
// scenario oracle agrees with recipes (POS deductions) and lots (alerts).
// Usage: node mock-data/validate.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const load = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const master = load("master.json");
const { menus, recipes } = load("recipes.json");
const opening = load("opening-stock.json");
const docs = load("documents.json");
const pos = load("pos-events.json");
const sc = load("scenarios.json");

const errors = [];
const fail = (msg) => errors.push(msg);

function index(list, key, label) {
  const map = new Map();
  for (const row of list) {
    if (map.has(row[key])) fail(`${label}: duplicate ${key} ${row[key]}`);
    map.set(row[key], row);
  }
  return map;
}
const sites = index(master.sites, "code", "sites");
const locations = index(master.locations, "code", "locations");
const roles = index(master.roles, "code", "roles");
const users = index(master.users, "code", "users");
const baseUnits = index(master.base_units, "code", "base_units");
const items = index(master.items, "code", "items");
const suppliers = index(master.suppliers, "code", "suppliers");
const recipeMap = index(recipes, "code", "recipes");
const menuMap = index(menus, "pos_menu_code", "menus");
const lots = index(opening.lots, "lot_code", "lots");
const pos_ = index(docs.purchase_orders, "code", "purchase_orders");
const requests = index(docs.replenishment_requests, "code", "replenishment_requests");
const events = index(pos.events, "event_id", "pos events");
const sources = index(pos.sources, "code", "pos sources");

const ref = (map, key, where) => { if (!map.has(key)) fail(`${where}: unknown ${key}`); };
const unitOf = (itemCode, unit, where) => {
  const item = items.get(itemCode);
  if (item && !item.units.some((u) => u.unit === unit)) fail(`${where}: ${itemCode} has no unit "${unit}"`);
};

for (const l of master.locations) ref(sites, l.site, `location ${l.code}`);
for (const u of master.users) {
  u.roles.forEach((r) => ref(roles, r, `user ${u.code}`));
  u.sites.filter((s) => s !== "*").forEach((s) => ref(sites, s, `user ${u.code}`));
}
for (const i of master.items) ref(baseUnits, i.base_unit, `item ${i.code}`);
for (const p of master.supplier_prices) {
  ref(suppliers, p.supplier, "supplier_price");
  ref(items, p.item, "supplier_price");
  unitOf(p.item, p.purchase_unit, `supplier_price ${p.supplier}/${p.item}`);
}

for (const m of menus) {
  if (m.recipe) ref(recipeMap, m.recipe, `menu ${m.pos_menu_code}`);
  else if (!m.intentionally_unmapped) fail(`menu ${m.pos_menu_code}: no recipe and not intentionally_unmapped`);
}
for (const r of recipes) {
  const versions = [...r.versions].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  versions.forEach((v, i) => { if (v.version !== i + 1) fail(`recipe ${r.code}: versions must be 1..n in effective order`); });
  for (const v of r.versions) v.ingredients.forEach((g) => ref(items, g.item, `recipe ${r.code} v${v.version}`));
  for (const o of r.options)
    for (const a of o.adjustments) [a.item, a.from, a.to].filter(Boolean).forEach((c) => ref(items, c, `option ${r.code}/${o.pos_option_code}`));
}

for (const l of opening.lots) {
  ref(items, l.item, `lot ${l.lot_code}`);
  ref(locations, l.location, `lot ${l.lot_code}`);
  if (!(l.qty > 0)) fail(`lot ${l.lot_code}: qty must be > 0`);
  if (l.received_at > opening.as_of) fail(`lot ${l.lot_code}: received after opening as_of`);
  if (l.expires_on < l.received_at.slice(0, 10)) fail(`lot ${l.lot_code}: expires before received`);
}

for (const po of docs.purchase_orders) {
  ref(suppliers, po.supplier, `po ${po.code}`);
  ref(sites, po.site, `po ${po.code}`);
  [po.created_by, po.approved_by, po.rejected_by].filter(Boolean).forEach((u) => ref(users, u, `po ${po.code}`));
  for (const line of po.lines) { ref(items, line.item, `po ${po.code}`); unitOf(line.item, line.purchase_unit, `po ${po.code}`); }
}
for (const rq of docs.replenishment_requests) {
  ref(sites, rq.site, `request ${rq.code}`);
  rq.lines.forEach((l) => ref(items, l.item, `request ${rq.code}`));
}

for (const e of pos.events) {
  ref(sources, e.source, `event ${e.event_id}`);
  const src = sources.get(e.source);
  if (src && !src.sites.includes(e.branch_code)) fail(`event ${e.event_id}: source ${e.source} not allowed for ${e.branch_code}`);
  if (e.original_event_id) ref(events, e.original_event_id, `event ${e.event_id}`);
  for (const line of e.lines) {
    ref(menuMap, line.menu_code, `event ${e.event_id}/${line.line_id}`);
    const recipe = recipeMap.get(menuMap.get(line.menu_code)?.recipe);
    for (const opt of line.options)
      if (!recipe?.options.some((o) => o.pos_option_code === opt)) fail(`event ${e.event_id}/${line.line_id}: option ${opt} not on menu ${line.menu_code}`);
  }
}

// ---- oracle: recipe explosion ------------------------------------------------
const round = (n) => Math.round(n * 10000) / 10000;
function versionAt(recipe, at) {
  return [...recipe.versions].filter((v) => v.effective_from <= at).sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
}
function explodeLine(line, at) {
  const recipe = recipeMap.get(menuMap.get(line.menu_code)?.recipe);
  if (!recipe) return null;
  const perDish = new Map(versionAt(recipe, at).ingredients.map((g) => [g.item, g.qty]));
  for (const code of line.options) {
    for (const a of recipe.options.find((o) => o.pos_option_code === code).adjustments) {
      if (a.type === "add") perDish.set(a.item, (perDish.get(a.item) ?? 0) + a.qty);
      if (a.type === "remove") perDish.delete(a.item);
      if (a.type === "replace" && perDish.has(a.from)) { perDish.set(a.to, (perDish.get(a.to) ?? 0) + perDish.get(a.from)); perDish.delete(a.from); }
    }
  }
  return new Map([...perDish].map(([item, qty]) => [item, round(qty * line.qty)]));
}
function explodeEvent(e) {
  const total = new Map();
  for (const line of e.lines) for (const [item, qty] of explodeLine(line, e.occurred_at) ?? []) total.set(item, round((total.get(item) ?? 0) + qty));
  return total;
}

// ---- oracle: alerts ----------------------------------------------------------
const today = new Date(sc.now).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const nearLimit = addDays(today, sc.near_expiry_days);
const expired = new Set(opening.lots.filter((l) => l.expires_on < today).map((l) => l.lot_code));
const nearExpiry = new Set(opening.lots.filter((l) => l.expires_on >= today && l.expires_on <= nearLimit).map((l) => l.lot_code));
const siteOfLot = (l) => locations.get(l.location)?.site;
const onHand = new Map();
for (const l of opening.lots) { const k = `${siteOfLot(l)}|${l.item}`; onHand.set(k, (onHand.get(k) ?? 0) + l.qty); }

// ---- scenario checks ---------------------------------------------------------
const scenarioIds = new Set(sc.scenarios.map((s) => s.id));
for (const s of sc.scenarios) {
  (s.after ?? []).forEach((a) => { if (!scenarioIds.has(a)) fail(`${s.id}: after unknown scenario ${a}`); });
  for (const [n, step] of s.steps.entries()) {
    const where = `${s.id} step ${n + 1}`;
    if (!users.has(step.actor) && !sources.has(step.actor)) fail(`${where}: unknown actor ${step.actor}`);
    const input = step.input ?? {};
    if (input.po) ref(pos_, input.po, where);
    if (input.request) ref(requests, input.request, where);
    if (input.lot) ref(lots, input.lot, where);
    if (input.location) ref(locations, input.location, where);
    (input.lines ?? []).forEach((l) => { if (l.lot) ref(lots, l.lot, where); if (l.item) ref(items, l.item, where); });

    if (step.command === "ingest_pos_event") {
      ref(events, input.event, where);
      const e = events.get(input.event);
      const want = step.expect?.deducted;
      if (e && want && e.event_type === "sale.completed" && Object.keys(want.items).length) {
        if (want.site !== e.branch_code) fail(`${where}: deducted.site ${want.site} != event branch ${e.branch_code}`);
        const got = explodeEvent(e);
        for (const [item, qty] of got) if (want.items[item] !== qty) fail(`${where}: ${item} expected ${want.items[item]} but recipes give ${qty}`);
        for (const item of Object.keys(want.items)) if (!got.has(item)) fail(`${where}: ${item} listed but recipes do not use it`);
      }
    }
    if (step.command === "read_dashboard") {
      const x = step.expect;
      x.expired_includes?.forEach((c) => { if (!expired.has(c)) fail(`${where}: ${c} is not expired at ${today}`); });
      x.near_expiry_includes?.forEach((c) => { if (!nearExpiry.has(c)) fail(`${where}: ${c} is not near expiry (${today}..${nearLimit})`); });
      x.below_reorder_includes?.forEach((b) => {
        const have = onHand.get(`${b.site}|${b.item}`) ?? 0;
        const rp = items.get(b.item).reorder_point[sites.get(b.site).type === "central" ? "central" : "branch"];
        if (have !== b.available || rp !== b.reorder_point || !(have < rp)) fail(`${where}: ${b.site}/${b.item} has ${have}, reorder point ${rp}`);
      });
      x.pending_po_includes?.forEach((c) => { if (pos_.get(c)?.status !== "pending_approval") fail(`${where}: ${c} is not pending_approval`); });
    }
  }
}

if (errors.length) {
  console.error(`mock-data invalid (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `mock-data ok: ${sites.size} sites, ${items.size} items, ${recipeMap.size} recipes, ${lots.size} lots, ` +
    `${events.size} POS events, ${sc.scenarios.length} scenarios · today ${today}: ${expired.size} expired, ${nearExpiry.size} near-expiry lots`,
);
