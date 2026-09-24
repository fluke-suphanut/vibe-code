---
paths:
  - "supabase/**"
  - "**/*.sql"
---

# Database changes

Load the `supabase` and `supabase-postgres-best-practices` skills first.

## Steps for a schema change

1. `pnpm sb migration new <NN>_<verb_noun>` (NN = ticket) — one migration per concern. Migrations already committed are frozen (a hook blocks editing them); fix forward with a new migration.
2. Write the SQL:
   - Enable RLS and create its policies in the same migration as the table. Policies check site membership and role from our own membership table, never `user_metadata`.
   - Quantities `numeric(18,4)` in base units, money `numeric(18,4)` THB, timestamps `timestamptz default now()`, business dates `date`.
   - Index every foreign key and every column a policy filters on.
3. Stock-moving commands are plpgsql functions, one per domain verb (`receive_goods`, `ship_transfer`, `ingest_pos_event`, `record_waste`, …):
   - Take an idempotency key and return the earlier result when it repeats.
   - Lock candidate lots with `select … for update` in lot-policy order (FEFO: `expires_on, received_at`; FIFO: `received_at`), skipping expired lots.
   - Write every ledger movement and document status change in the one call.
   - `security definer` with `set search_path = ''` (app roles cannot write domain tables directly), starting with `perform app.require_role(...)` and `perform app.require_site(...)`; `grant execute ... to authenticated` explicitly.
   - Use `app.now()` / `app.today()` for time, raise machine error codes, and call `app.audit(...)` for approvals and adjustments (conventions in `docs/architecture.md`).
4. Ledger immutability: revoke `update`/`delete` on the ledger from app roles and add a trigger that raises on either.
5. Apply locally with `pnpm db:reset` (all migrations, then seed modules in `scripts/seed/modules/`). Always go through `pnpm sb …`, never bare `supabase`: the wrapper points at this worktree's own stack.
6. Test with pgTAP in `supabase/tests/` (`pnpm db:test`) and Vitest scenarios in `tests/db/`, covering RLS per role and each function's mock-data scenarios.
7. Regenerate `src/lib/db/types.ts` with `pnpm db:types` and commit it.

## Remote project

`jgdmggsvfpnvjlbvcpca` is shared. Read from it freely (advisors, logs, `select`); pushing migrations or running DDL/DML there waits for the user's explicit go-ahead.
