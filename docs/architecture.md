# Architecture and conventions

How the code is laid out and how a ticket adds a feature without editing another ticket's files. Tickets run in parallel worktrees, so each convention here exists to keep merges mechanical.

## Layout

| Path                          | What lives there                                                                                                                                                   | Naming                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/(app)/<route>/`      | Signed-in pages (the `(app)` layout adds the shell and requires a user)                                                                                            | Thai UI copy, English route names: `/stock`, `/purchase-orders`, `/receiving`, `/transfers`, `/pos`, `/waste`, `/counts`, `/recipes`, `/items`, `/reports`, `/settings` |
| `src/app/api/<name>/route.ts` | Machine-to-machine endpoints (POS webhook); they authenticate themselves, the proxy skips `/api`                                                                   |                                                                                                                                                                         |
| `src/features/<feature>/`     | `queries.ts` (server-only reads), `actions.ts` (`"use server"` mutations), feature components                                                                      | one folder per ticket feature                                                                                                                                           |
| `src/components/ui.tsx`       | Shared primitives: `PageHeader`, `Section`, `Card`, `Button`, `Field`, `Input`, `Select`, `Table/Th/Td`, `Status`, `Notice`, `EmptyState`                          | reuse before adding                                                                                                                                                     |
| `src/lib/`                    | `auth.ts` (`requireUser`, `hasAnyRole`), `site.ts` (`getCurrentSite`), `format.ts` (Thai numbers/units/dates), `errors.ts`, `nav.ts`, `supabase/{server,admin}.ts` |                                                                                                                                                                         |
| `supabase/migrations/`        | Schema, RLS and domain functions                                                                                                                                   | create with `pnpm sb migration new <NN>_<name>`                                                                                                                         |
| `supabase/tests/`             | pgTAP                                                                                                                                                              | `<NN>_<name>.sql`                                                                                                                                                       |
| `tests/db/`                   | Vitest DB integration + mock-data scenarios                                                                                                                        | `<NN>-<name>.test.ts`                                                                                                                                                   |
| `e2e/`                        | Playwright, desktop + tablet projects                                                                                                                              | `<NN>-<name>.spec.ts`                                                                                                                                                   |
| `scripts/seed/modules/`       | Baseline seed, run in filename order by `pnpm db:seed`                                                                                                             | `<NN>-<name>.ts`, default-export a `SeedModule`                                                                                                                         |
| `mock-data/`                  | Fixtures + oracle (`import { mock, scenario, posEvent, mockUserId } from "mock-data"` via relative path)                                                           |                                                                                                                                                                         |

Shared files a ticket may touch, one line or entry each: `src/lib/nav.ts`, `src/lib/errors.ts`. Everything else a ticket adds is a new file.

## Local database per worktree

`pnpm sb <args>` wraps the Supabase CLI with this worktree's own project id and ports (`.supabase-local.json`), and writes the stack's URL and keys into `.env.local` on `start`.

```
pnpm sb start        # once per worktree (~30 s when images are cached)
pnpm db:reset        # all migrations + pnpm db:seed
pnpm db:test         # pgTAP (supabase/tests)
pnpm test            # Vitest: unit + db projects (db needs the stack running and seeded)
pnpm e2e             # Playwright on the workspace port (.superset/.port, or PORT)
pnpm verify          # everything above except e2e
pnpm sb stop --no-backup   # when the worktree is finished
```

## Database design

- **Reads**: tables in `public` with RLS; `authenticated` gets `select` only on domain tables, filtered by `app.can_access_site(site_id)` and roles. anon gets nothing (default privileges revoke it; `supabase/tests/000_rls_everywhere.sql` enforces RLS on every table).
- **Writes**: domain commands are plpgsql functions in `public`, called with `supabase.rpc(...)`. They are `security definer` with `set search_path = ''`, and begin with `perform app.require_role(array[...]::public.app_role[])` and `perform app.require_site(<site>)`. Grant `execute` to `authenticated` explicitly (default privileges revoke it). Internal helpers that must never be called directly live in schema `app`.
- **Grants** (since 02): new functions in any schema are executable by nobody until granted, so grant `execute` on an `app.*` helper used in a policy to `authenticated` too; `authenticated` never gets `truncate` (it bypasses RLS). Master data (`sites`, `locations`, `app_users`, `user_roles`, `user_sites`) is read-only to app roles and changes only through the ticket 02 admin commands.
- **Errors**: raise the machine code as the message — `raise exception 'self_approval_forbidden' using errcode = 'P0001'`; use errcode `42501` for `forbidden`. Map new codes to Thai in `src/lib/errors.ts`.
- **Clock**: domain logic uses `app.now()` and `app.today()` (Bangkok date), never `now()`/`current_date`, so tests can freeze time.
- **Audit**: `perform app.audit(action, entity, entity_id, reason, before, after, site_id)` for approvals, rejections, adjustments and master-data edits.
- **Idempotency**: stock-moving commands take `p_idempotency_key text`; ticket 04 provides the shared `command_log` helpers.
- **Types**: `numeric(18,4)` for quantities (base units) and THB. postgres.js returns numeric as strings, PostgREST as JSON numbers; compare with `Number(...)`.
- **Generated types**: `src/lib/db/types.ts` types the Supabase clients. Run `pnpm db:types` after every migration change and commit the result; when two branches both change it, the merge regenerates it from the merged migrations instead of hand-resolving.

## App patterns

- Pages are Server Components: `const user = await requireUser(); const site = await getCurrentSite(user);` then read through `createClient()` (RLS applies). Hide actions the user's roles cannot perform, but rely on the database for enforcement.
- Mutations are Server Actions that call one domain function via `rpc`, return `{ error: errorMessage(error) }` on failure, and `revalidatePath` on success. Forms use `useActionState`.
- `createAdminClient()` (service role) is only for code with no user session, such as the POS webhook.
- Quantities are always shown with units via `formatQty`; dates via `formatDate`/`formatDateTime`.

## Tests

- `tests/helpers/db.ts` → `scenario(async (s) => { await s.as("U-WH", (sql) => sql\`select receive_goods(...)\`) })`: one rolled-back transaction per test, each `as`a savepoint under that user's RLS, clock frozen at the mock now. Assert with`s.admin(...)`.
- Name tests after the scenario or criterion they prove (`S02: replay does not add stock`), and drive the numbers from `mock-data/scenarios.json` rather than restating them.
