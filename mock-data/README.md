# Mock data

Fixtures for seeding local Supabase and the oracle for tests. Mock "now" is `2026-09-24T03:00:00Z` (10:00 Bangkok); every expiry and alert is computed against it.

Run `node mock-data/validate.mjs` after any edit: it checks every cross-reference and recomputes POS deductions from recipes and alerts from lots, so a wrong number in `scenarios.json` fails loudly.

## Two layers

| Layer | Files | How it enters the database |
| --- | --- | --- |
| **Baseline** | `master.json`, `recipes.json`, `opening-stock.json`, `documents.json` | Seeded directly. Opening lots become `opening_balance` ledger movements; documents are only in states that do not move stock (draft, pending, approved, rejected). |
| **Scenarios** | `pos-events.json`, `scenarios.json` | Never seeded as rows. Tests and the demo seed replay each step through the real command (Postgres function / route), so every stock-moving document is produced by the system and the ledger stays consistent. |

Each scenario starts from a fresh baseline unless it lists `after`. Tickets name the scenarios they must pass (`scenario.ticket`).

## Conventions

- Codes (`PORK-MINCED`, `CW-PORK-A`, `U-MGR-SIAM`) are stable natural keys; the seed maps them to UUIDs and tests look rows up by code.
- Quantities are base units (g / ml / pc); `unit_cost_thb` is per base unit, excluding tax and shipping.
- Timestamps are UTC; `expires_on` and `business_date` are Bangkok calendar dates.
- A site's **assortment** is the items it has opening lots for; below-reorder alerts apply only to those items.
- Local-only logins: every user in `master.json` signs in with the password the seed script defines (`SEED_USER_PASSWORD` in `.env.local`).

## Scenario map (spec §8)

| Scenario | Proves | Ticket |
| --- | --- | --- |
| S01 | approval, self-approval ban, unapproved PO cannot be sent | 05 |
| S02 | partial receipt 70/100 kg, replay is a no-op | 07 |
| S03 | FEFO/FIFO lot picking, expired lot skipped, ship 10 kg receive 9 kg | 08 |
| S04, S05, S10, S11 | POS deduction, duplicate event, branch isolation, recipe version at sale time, options | 09 |
| S06 | waste 2 kg from a lot | 10 |
| S15 | count variance needs reason and approval | 11 |
| S09, S12 | exception queue (no recipe, insufficient stock), safe retry | 12 |
| S13, S14 | cancel reverses into original lots; refund of cooked food becomes waste | 13 |
| S07 | dashboard alerts | 14 |
| S08 | branch scoping and forbidden actions | 01 |
