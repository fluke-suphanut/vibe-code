import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { mock } from "../../mock-data";

export type SeedContext = {
  /** Superuser connection (bypasses RLS). Wrap multi-row work in `sql.begin`. */
  sql: postgres.Sql;
  /** Supabase admin client (secret key) for Auth admin calls. */
  admin: SupabaseClient;
  mock: typeof mock;
  /** Password every mock user signs in with (local only). */
  password: string;
  log: (message: string) => void;
};

/** A seed module: `scripts/seed/modules/<NN>-<feature>.ts` default-exports one of these. */
export type SeedModule = (ctx: SeedContext) => Promise<void>;

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; run \`pnpm sb start\` to write .env.local`);
  return value;
}

export function createSeedContext(): SeedContext {
  return {
    sql: postgres(requireEnv("DATABASE_URL"), { max: 4, onnotice: () => {} }),
    admin: createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    mock,
    password: requireEnv("SEED_USER_PASSWORD"),
    log: (message) => console.log(`  ${message}`),
  };
}
