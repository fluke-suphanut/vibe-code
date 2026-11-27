# Restaurant Stock

![Banner: a warehouse full of crates linked by dotted lines to three small shop stalls](docs/banner.png)

A web app that tracks ingredient stock for a restaurant group with one central warehouse and several branches.

Portfolio: https://suphanut.pages.dev

## What it does

The UI text is in Thai. The MVP covers these features:

- Sign-in with Supabase Auth. Each user sees only the sites their role allows. Row-level security in Postgres enforces this.
- Settings for sites, storage locations and users, with an audit history of every change.
- Ingredients (items) with base units (g, ml, pc) and purchase-unit conversions.
- Stock by lot, with expiry status and a per-item FEFO or FIFO policy. An append-only ledger records each movement.
- Suppliers, supplier prices and purchase orders with an approval step. A creator cannot approve their own purchase order.
- Versioned recipes, POS menu mapping and a calculator that shows the ingredients a menu uses.
- Branch replenishment: request, approve, ship (the system picks lots), receive and resolve differences.
- Waste records per lot.
- An overview page with KPIs and charts, and a page that lists photo credits.

## Why

`spec.md` describes the goal: reduce stock-outs, waste and food cost across branches. `docs/demo.md` describes a timed MVP demo. The repo also shows an agent-driven workflow. Tickets live in `.scratch/restaurant-stock-mvp/issues/`, and Claude Code agents, hooks and rules live in `.claude/`.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript, pnpm
- Supabase (Postgres 17, Auth, row-level security), with domain logic in plpgsql functions
- Tailwind CSS 4, lucide-react
- Vitest, pgTAP and Playwright for tests

## How to run

You need Node.js, pnpm, Docker and the Supabase CLI.

1. Install dependencies.

   ```bash
   pnpm install
   ```

2. Create a local env file.

   ```bash
   cp .env.example .env.local
   ```

   The app reads these variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `SEED_USER_PASSWORD`, `POS_WEBHOOK_SECRET` and `DEMO_LOGIN`.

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

6. Run the checks: `pnpm verify` (typecheck, lint, mock-data validation, pgTAP and Vitest) and `pnpm e2e` (Playwright).

## Example

A branch replenishment flow with made-up numbers:

1. A branch manager requests 10 kg of minced pork from the central warehouse.
2. The warehouse user ships the request. The system picks lots by FEFO and skips expired lots. The stock now shows as in transit.
3. The branch manager receives 9 kg. The transfer differences page shows 1 kg to investigate.

## Limits

- This is an MVP. Goods receipt, POS sales ingest, stock counts, the POS exception queue, POS cancel and refund, and reports are not built yet. `docs/demo.md` lists them as next-round work.
- `POS_WEBHOOK_SECRET` exists in the env file, but the repo has no POS webhook route yet.
- All data is mock data from `mock-data/`, with a fixed mock date in September 2026.
- It runs against a local Supabase stack only. The repo has no deployment config.
- Some business rules in `spec.md` section 11 are still assumptions that wait for confirmation.

## Licence

This repository has no licence file, so default copyright applies. The food photos in `public/images/` come from Wikimedia Commons under CC0, CC BY or CC BY-SA licences, with credits in `public/images/CREDITS.md`. The Supabase agent skills in `.claude/skills/` come from the `supabase/agent-skills` repository, as `skills-lock.json` records.
