# Restaurant Stock (ระบบสต็อกร้านอาหาร)

Multi-branch restaurant stock web app: one central warehouse (คลังกลาง) buys, receives and distributes to branches; POS sales deduct ingredients through recipes. MVP scope is `spec.md` §10.

- `spec.md` — source of truth for business rules, formulas (§6), POS contract (§7) and acceptance criteria (§8). Read the sections a change touches before designing it.
- `DESIGN.md` — visual system; `.claude/rules/ui.md` adapts it to this app.
- `mock-data/` — seed fixtures and scenario oracle mapped to spec §8. Read its README before seeding or writing tests.
- Tickets live in `.scratch/restaurant-stock-mvp/issues/`, one per workspace; implement one with `/implement-ticket <NN>`.

## Stack

Next.js 16 (App Router, TypeScript) + pnpm · Supabase (Postgres, Auth, RLS) · Tailwind v4 · Vitest · Playwright. `docs/architecture.md` holds the layout, database and test conventions every ticket follows; read it before adding a feature. `package.json` scripts are the command reference.

@AGENTS.md

Identifiers, commits and comments are English; all UI copy is Thai.

## Domain words

Use these exact terms in code, UI labels and tickets.

- **site** — the central warehouse or a branch. **location** — a storage point inside a site.
- **item** — an ingredient. **base unit** — g, ml or pc; every quantity is stored and computed in base units, and purchase/usage units convert through the item's unit conversions.
- **lot** — a received batch with expiry date and unit cost. **lot policy** — FEFO or FIFO, configured per item.
- **ledger** — the append-only stock movement table; each stock change is one movement referencing its source document.
- **available / reserved / in transit** — spec §6 formula; in-transit stock belongs to neither site.
- **reversal** — a new movement that cancels an earlier one; the only way to correct the ledger.
- **idempotency key** — identifies a command so a replay is a no-op; for POS it is event ID + line ID + transition type.
- **exception queue** — POS lines that cannot be deducted (no recipe, bad conversion, insufficient stock), held until fixed and retried.
- **business date** — the POS-reported sales day. Timestamps are stored UTC and shown in Asia/Bangkok.

## Invariants

Every change keeps these; the `ledger-reviewer` and `access-reviewer` agents check them.

1. Stock changes happen only inside Postgres functions that write ledger movements in one transaction, locking the lots they consume. Application code calls the function and receives the result.
2. Ledger rows are immutable; corrections are reversals.
3. Every table has RLS, scoped by the caller's site membership and role (spec §3).
4. Every stock-moving command takes an idempotency key; replaying it changes nothing.
5. Quantities and money are `numeric`.
6. Unconfirmed spec §11 decisions stay configurable, using the assumptions below as defaults.

## Assumptions for spec §11 (pending confirmation)

Lot policy per item · POS speaks our own JSON webhook contract (`mock-data/pos-events.json`) plus a simulator · distribution is central → branch only · single-level PO approval, and a creator cannot approve their own PO · insufficient stock sends the whole POS line to the exception queue, never negative stock · lot cost is the actual receipt price excluding tax and shipping.

## Supabase

- The `supabase` MCP server points at remote project `jgdmggsvfpnvjlbvcpca`, shared by every workspace and teammate. Use it for docs, advisors, logs and read-only queries. Schema changes go through migration files applied to local Supabase; anything applied to remote waits for the user's go-ahead (a hook asks).
- Load the `supabase` and `supabase-postgres-best-practices` skills before database work; the migration workflow is in `.claude/rules/database.md`.

## Workspaces

Tickets run in parallel git worktrees. Each worktree has its own local Supabase stack through `pnpm sb …` (never bare `supabase`) and its own dev-server port (`.superset/.port`, reserved by `.superset/setup.sh`; start the app with `.superset/run.sh`).

## Done

A change is done when `pnpm verify` is green (typecheck, lint, mock-data validation, pgTAP, Vitest) after `pnpm db:reset`, each acceptance criterion it claims has a test, the mock-data scenarios it names pass, and UI changes pass `pnpm e2e` and a screenshot check against `.claude/rules/ui.md`.
