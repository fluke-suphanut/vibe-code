// DB integration test harness.
//
//   await scenario(async (s) => {
//     await s.as("U-MGR-SIAM", (sql) => sql`select * from sites`);   // runs under RLS as that user
//     await expect(s.as("U-DUAL", (sql) => sql`select approve_po(...)`)).rejects.toThrow(/self_approval/);
//     const [row] = await s.admin((sql) => sql`select ...`);         // superuser: setup and assertions
//   });
//
// The whole scenario runs in one transaction that is always rolled back, so tests are
// isolated against the seeded baseline. Each `as`/`admin` call is a savepoint: a failing
// command rolls back only itself and the scenario continues. The clock is frozen at the
// mock "now" through app.now().
import postgres from "postgres";
import { MOCK_NOW, mockUserId } from "../../mock-data";

let pool: postgres.Sql | undefined;
export function db(): postgres.Sql {
  pool ??= postgres(process.env.DATABASE_URL!, { max: 4, onnotice: () => {} });
  return pool;
}

type Tx = postgres.TransactionSql;
const ROLLBACK = Symbol("rollback");

export type Scenario = {
  /** Run as a mock-data user (code like "U-MGR-SIAM"), or as anon with null. */
  as<T>(user: string | null, fn: (sql: Tx) => Promise<T>): Promise<T>;
  /** Run as superuser, bypassing RLS. */
  admin<T>(fn: (sql: Tx) => Promise<T>): Promise<T>;
  /** Move the frozen clock (ISO timestamp). */
  setNow(iso: string): Promise<void>;
  /** id of the row with this natural code, e.g. idOf("sites", "BR-SIAM"). */
  idOf(table: string, code: string): Promise<string>;
};

export async function scenario(fn: (s: Scenario) => Promise<void>, opts: { now?: string } = {}): Promise<void> {
  try {
    await db().begin(async (tx) => {
      await tx`select set_config('app.now', ${opts.now ?? MOCK_NOW}, true)`;
      const s: Scenario = {
        async as(user, body) {
          return (await tx.savepoint(async (sp) => {
            if (user) {
              const claims = JSON.stringify({ sub: mockUserId(user), role: "authenticated", aud: "authenticated" });
              await sp`select set_config('request.jwt.claims', ${claims}, true)`;
              await sp`set local role authenticated`;
            } else {
              await sp`select set_config('request.jwt.claims', ${JSON.stringify({ role: "anon" })}, true)`;
              await sp`set local role anon`;
            }
            const result = await body(sp);
            await sp`reset role`;
            await sp`select set_config('request.jwt.claims', '', true)`;
            return result;
          })) as Awaited<ReturnType<typeof body>>;
        },
        async admin(body) {
          return (await tx.savepoint((sp) => body(sp))) as Awaited<ReturnType<typeof body>>;
        },
        async setNow(iso) {
          await tx`select set_config('app.now', ${iso}, true)`;
        },
        async idOf(table, code) {
          const rows = await tx`select id from ${tx("public." + table)} where code = ${code}`;
          if (!rows.length) throw new Error(`no ${table} row with code ${code}`);
          return rows[0].id as string;
        },
      };
      await fn(s);
      throw ROLLBACK;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
}
