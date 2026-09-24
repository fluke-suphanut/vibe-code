import { mockUserId } from "../../../mock-data";
import type { SeedModule } from "../context";

/** Idempotency key of a seeded opening lot; tests look movements up by it. */
export const openingKey = (lotCode: string) => `OPENING-${lotCode}`;

// Opening lots from mock-data/opening-stock.json (ticket 04). Each lot goes through the real
// command, post_opening_balance, signed in as `posted_by` under RLS with the clock frozen at
// `as_of`, so the baseline ledger is exactly what the system itself would write. Rerunning the
// seed replays the same idempotency keys and changes nothing.
const seed: SeedModule = async ({ sql, mock, log }) => {
  const { as_of, posted_by, lots } = mock.opening;
  const claims = JSON.stringify({ sub: mockUserId(posted_by), role: "authenticated", aud: "authenticated" });
  let created = 0;

  await sql.begin(async (tx) => {
    await tx`select set_config('app.now', ${as_of}, true), set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    for (const l of lots) {
      const [{ result }] = await tx<{ result: { result: string } }[]>`
        select public.post_opening_balance(
          (select id from public.locations where code = ${l.location}),
          (select id from public.items where code = ${l.item}),
          ${l.lot_code}, ${l.qty}, ${l.unit_cost_thb}, ${l.received_at}, ${l.expires_on}, ${openingKey(l.lot_code)}
        ) as result`;
      if (result.result === "ok") created++;
    }
  });
  log(`${lots.length} opening lots (${created} new) posted as ${posted_by} at ${as_of}`);
};

export default seed;
