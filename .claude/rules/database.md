---
paths:
  - "supabase/**"
  - "**/*.sql"
---

# Database changes

Load the `supabase` and `supabase-postgres-best-practices` skills first.

## Steps for a schema change

1. `supabase migration new <verb_noun>` — one migration per concern. Migrations already committed are frozen (a hook blocks editing them); fix forward with a new migration.
2. Write the SQL:
   - Enable RLS and create its policies in the same migration as the table. Policies check site membership and role from our own membership table, never `user_metadata`.
   - Quantities `numeric(18,4)` in base units, money `numeric(18,4)` THB, timestamps `timestamptz default now()`, business dates `date`.
   - Index every foreign key and every column a policy filters on.
3. Stock-moving commands are plpgsql functions, one per domain verb (`receive_goods`, `ship_transfer`, `ingest_pos_event`, `record_waste`, …):
   - Take an idempotency key and return the earlier result when it repeats.
   - Lock candidate lots with `select … for update` in lot-policy order (FEFO: `expires_on, received_at`; FIFO: `received_at`), skipping expired lots.
   - Write every ledger movement and document status change in the one call.
   - Prefer `security invoker`. A `security definer` function sets `search_path = ''` and checks the caller's role and site itself before touching data.
4. Ledger immutability: revoke `update`/`delete` on the ledger from app roles and add a trigger that raises on either.
5. Apply locally with `supabase db reset` (all migrations + seed from `mock-data/`).
6. Test with pgTAP files in `supabase/tests/` (`supabase test db`), covering RLS per role and each function's mock-data scenarios.
7. Regenerate TypeScript types from the local database into the types file ticket 01 establishes.

## Remote project

`jgdmggsvfpnvjlbvcpca` is shared. Read from it freely (advisors, logs, `select`); pushing migrations or running DDL/DML there waits for the user's explicit go-ahead.
