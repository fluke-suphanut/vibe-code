// `pnpm db:seed`: load the mock-data baseline into the local database.
// Runs every module in scripts/seed/modules in filename order (NN = ticket number),
// so a ticket adds its seed by adding a file, never by editing another ticket's.
import { config } from "dotenv";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSeedContext, type SeedModule } from "./context";

config({ path: ".env.local", quiet: true });

const dir = join(process.cwd(), "scripts/seed/modules");
const files = readdirSync(dir)
  .filter((f) => /^\d{2}-.+\.ts$/.test(f))
  .sort();

const ctx = createSeedContext();
try {
  for (const file of files) {
    console.log(`seed ${file}`);
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as { default: SeedModule };
    await mod.default(ctx);
  }
  console.log(`seeded ${files.length} modules`);
} finally {
  await ctx.sql.end();
}
