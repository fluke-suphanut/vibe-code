# Restaurant Stock

> A web app that tracks ingredient stock for a restaurant group with one central warehouse and several branches.

## Overview

Restaurant Stock is a Next.js app on a local Supabase stack. The UI text is in Thai.
The central warehouse buys and receives stock and ships it to branches. Each user sees only the sites their role allows.

The repo also shows an agent-driven workflow. Tickets live in `.scratch/restaurant-stock-mvp/issues/`, and Claude Code agents, hooks and rules live in `.claude/`.

## Objectives

`spec.md` describes the goal: reduce stock-outs, waste and food cost across branches. `docs/demo.md` describes a timed MVP demo.

## Key Features

The MVP covers these features:

- Sign-in with Supabase Auth. Each user sees only the sites their role allows. Row-level security in Postgres enforces this.
- Settings for sites, storage locations and users, with an audit history of every change.
- Ingredients (items) with base units (g, ml, pc) and purchase-unit conversions.
- Stock by lot, with expiry status and a per-item FEFO or FIFO policy. An append-only ledger records each movement.
- Suppliers, supplier prices and purchase orders with an approval step. A creator cannot approve their own purchase order.
- Versioned recipes, POS menu mapping and a calculator that shows the ingredients a menu uses.
- Branch replenishment: request, approve, ship (the system picks lots), receive and resolve differences.
- Waste records per lot.
- An overview page with KPIs and charts, and a page that lists photo credits.

## Architecture

| Layer | Where | What it does |
| --- | --- | --- |
| Request guard | `src/proxy.ts` | Refreshes the Supabase session cookie and sends signed-out users to `/login`. `/login` and `/credits` stay public. |
| Pages | `src/app/(app)/<route>/` | Signed-in Server Component pages. The `(app)` layout adds the app shell. |
| Features | `src/features/<feature>/` | `queries.ts` for server-only reads, `actions.ts` for Server Actions, and feature components. |
| Shared code | `src/lib/`, `src/components/` | Auth helpers, current site, Thai formatting, error messages, navigation, Supabase clients, UI primitives. |
| Database | `supabase/migrations/` | Postgres tables with row-level security. Writes go through plpgsql domain functions called with `supabase.rpc(...)`. |

`docs/architecture.md` describes the layout and the database and test conventions in full.

## System Workflow

A write request moves through the app like this:

```text
browser -> src/proxy.ts (session check) -> page (requireUser, getCurrentSite)
        -> Server Action -> supabase.rpc(<domain function>)
        -> plpgsql function: check role and site, write rows and ledger movements, write audit entry
        -> Server Action revalidates the page
```

Reads go from the page through the user's Supabase client, so row-level security filters every row.

## Tech Stack

- Next.js 16 (App Router), React 19, TypeScript, pnpm
- Supabase (Postgres 17, Auth, row-level security), with domain logic in plpgsql functions
- Tailwind CSS 4, lucide-react
- Vitest, pgTAP and Playwright for tests

## Quick Start

You need Node.js, pnpm, Docker and the Supabase CLI.

1. Install dependencies.

   ```bash
   pnpm install
   ```

2. Create a local env file.

   ```bash
   cp .env.example .env.local
   ```

3. Start a local Supabase stack. This command also writes the stack URL and keys into `.env.local`.

   ```bash
   pnpm sb start
   ```

4. Apply the migrations and seed the mock data. Add the demo activity if you want every screen to show data.

   ```bash
   pnpm db:reset
   pnpm db:seed:demo
   ```

5. Start the dev server and open http://localhost:3000.

   ```bash
   pnpm dev
   ```

## Configuration

`.env.example` lists these variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `SEED_USER_PASSWORD`, `POS_WEBHOOK_SECRET` and `DEMO_LOGIN`.

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase clients in the app and the request guard. |
| `SUPABASE_SECRET_KEY` | Service-role client for user administration in settings. |
| `DATABASE_URL` | Direct Postgres access for seeds, Vitest DB tests and Playwright specs. |
| `SEED_USER_PASSWORD` | Password the seed gives every mock-data user. |
| `DEMO_LOGIN` | Set to `1` to show one-click demo sign-in. It stays off when `NODE_ENV` is `production` or `SEED_USER_PASSWORD` is empty. |
| `POS_WEBHOOK_SECRET` | Present in the env file. No code reads it yet. |
| `PORT` | Port for the Playwright dev server. Without it, Playwright uses `.superset/.port` or 3100. |
| `E2E_SCREENSHOT_DIR` | Optional folder where Playwright specs save screenshots. |

`pnpm sb` gives each git worktree its own Supabase project id and ports, stored in `.supabase-local.json`.

## Usage

A branch replenishment flow with made-up numbers:

1. A branch manager requests 10 kg of minced pork from the central warehouse.
2. The warehouse user ships the request. The system picks lots by FEFO and skips expired lots. The stock now shows as in transit.
3. The branch manager receives 9 kg. The transfer differences page shows 1 kg to investigate.

To reset the data to the starting state, run `pnpm db:reset`.

## Project Structure

| Path | Purpose |
| --- | --- |
| `src/app/` | Routes: `login`, `credits` and the signed-in `(app)` pages. |
| `src/features/` | One folder per feature: items, overview, purchasing, recipes, settings, stock, transfers, waste. |
| `src/lib/`, `src/components/` | Shared helpers and UI primitives. |
| `supabase/migrations/`, `supabase/tests/` | Schema, row-level security, domain functions and pgTAP tests. |
| `mock-data/` | Seed fixtures and test scenarios, with `validate.mjs`. |
| `scripts/sb.mjs`, `scripts/seed/` | Supabase CLI wrapper per worktree, and seed scripts. |
| `tests/` | Vitest DB integration tests and helpers. |
| `e2e/` | Playwright specs. |
| `public/images/` | Food photos and `CREDITS.md`. |
| `docs/` | Architecture, demo script, flowcharts, design notes and ADRs. |
| `.scratch/restaurant-stock-mvp/issues/` | Tickets. |
| `.claude/`, `.superset/` | Claude Code agents, hooks, rules and skills; workspace setup and run scripts. |

## Testing & Evaluation

Run the checks: `pnpm verify` (typecheck, lint, mock-data validation, pgTAP and Vitest) and `pnpm e2e` (Playwright).

| Command | What it runs |
| --- | --- |
| `pnpm test:unit` | Vitest unit tests in `src/**/*.test.ts`. |
| `pnpm test:db` | Vitest DB tests in `tests/db/`. They need the local stack running and seeded. |
| `pnpm db:test` | pgTAP tests in `supabase/tests/`. |
| `node mock-data/validate.mjs` | Cross-checks the mock data and recomputes expected numbers. |
| `pnpm e2e` | Playwright on a desktop and a tablet viewport. |

The repo has no CI configuration.

## Deployment

It runs against a local Supabase stack only. The repo has no deployment config.

## Monitoring & Observability

The app has no logging setup, metrics or health endpoint. Domain functions write approvals, rejections, adjustments and master-data edits to an audit log. The settings history page shows it.

## Security

- Supabase Auth handles sign-in. `src/proxy.ts` redirects signed-out users to `/login`.
- Every table has row-level security. Writes go through `security definer` functions that check the caller's role and site.
- `SUPABASE_SECRET_KEY` is used only in server-only code (`src/lib/supabase/admin.ts`).
- `.gitignore` excludes `.env` and `.env.*` except `.env.example`.
- Demo sign-in works only for mock-data users, only when `DEMO_LOGIN=1`, and never in production.

## Troubleshooting

- The DB tests stop with `DATABASE_URL missing`: `.env.local` has no database URL. Run `pnpm sb start`, then `pnpm db:reset`.
- The DB tests stop with `database is not seeded`: the local database has no users. Run `pnpm db:reset`.
- `no free Supabase slot among 80`: all local stack slots are taken. Stop finished stacks with `pnpm sb stop --no-backup`.
- `pnpm sb start` fails: Docker must be running for the local Supabase stack.
- Use `pnpm sb <args>`, not bare `supabase`, so the command targets this worktree's own stack.

## Known Limitations

- This is an MVP. Goods receipt, POS sales ingest, stock counts, the POS exception queue, POS cancel and refund, and reports are not built yet. `docs/demo.md` lists them as next-round work.
- `POS_WEBHOOK_SECRET` exists in the env file, but the repo has no POS webhook route yet.
- All data is mock data from `mock-data/`, with a fixed mock date in September 2026.
- It runs against a local Supabase stack only. The repo has no deployment config.
- Some business rules in `spec.md` section 11 are still assumptions that wait for confirmation.

## Contributing

This is a personal project. Open an issue to report a bug or suggest a change.

## Documentation

- [spec.md](spec.md): functional specification and business rules.
- [docs/architecture.md](docs/architecture.md): code layout and conventions.
- [docs/demo.md](docs/demo.md): MVP demo script.
- [docs/flowcharts.md](docs/flowcharts.md): system flowcharts.
- [DESIGN.md](DESIGN.md) and [docs/adr/](docs/adr/): design system and design decisions.
- [mock-data/README.md](mock-data/README.md): mock data and test scenarios.
- [CLAUDE.md](CLAUDE.md): domain words, invariants and agent workflow.

Portfolio: https://suphanut.pages.dev

## License & Ownership

This repository has no licence file, so default copyright applies. The food photos in `public/images/` come from Wikimedia Commons under CC0, CC BY or CC BY-SA licences, with credits in `public/images/CREDITS.md`. The Supabase agent skills in `.claude/skills/` come from the `supabase/agent-skills` repository, as `skills-lock.json` records.

Maintained by fluke-suphanut.
