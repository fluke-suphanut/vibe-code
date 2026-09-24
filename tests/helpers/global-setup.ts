import { config } from "dotenv";
import postgres from "postgres";

// Fail fast with a useful message when the worktree's database is missing or unseeded.
export default async function setup() {
  config({ path: ".env.local", quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing: run `pnpm sb start` then `pnpm db:reset`");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from public.app_users`;
    if (n === 0) throw new Error("database is not seeded: run `pnpm db:reset`");
  } finally {
    await sql.end();
  }
}
