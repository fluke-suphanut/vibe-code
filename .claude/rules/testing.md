---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.spec.ts"
  - "e2e/**"
  - "supabase/tests/**"
---

# Tests

- Each acceptance criterion gets at least one test named after it, citing the spec section or scenario id (`S04: duplicate POS event does not deduct twice`).
- `mock-data/scenarios.json` is the oracle: drive each step through the real command and assert its `expect` block. When a number looks wrong, fix it in mock-data and rerun `node mock-data/validate.mjs`; the test never hard-codes a different value.
- Stock behaviour runs against local Supabase (pgTAP or integration tests through the Postgres functions). Mocks stop at the network edge: POS webhooks, email, clock.
- Every stock-moving command test replays the same idempotency key and asserts the ledger is unchanged.
- Freeze the clock at the mock "now" (`2026-09-24T03:00:00Z`) so expiry and recipe-version logic is deterministic.
- Permission tests sign in as the mock-data users (`U-MGR-SIAM`, `U-DUAL`, …) instead of calling with the service role.
