#!/usr/bin/env node
// `pnpm sb <supabase args>`: run the Supabase CLI against this worktree's own local stack.
//
// Every git worktree gets a slot: a unique docker project id and a block of ports
// (api 55xx1, db 55xx2, shadow 55xx3), stored in .supabase-local.json. Parallel
// worktrees therefore never share containers, ports or data. After `start`, the
// stack's URL and keys are written into .env.local for Next.js, tests and seeds.
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { basename, join } from "node:path";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();
const stateFile = join(root, ".supabase-local.json");
const SLOTS = 80;
const portsFor = (slot) => ({
  api: 55001 + slot * 10,
  db: 55002 + slot * 10,
  shadow: 55003 + slot * 10,
});

function listening(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

function slotsClaimedElsewhere() {
  const claimed = new Set();
  const out = execFileSync("git", ["-C", root, "worktree", "list", "--porcelain"], { encoding: "utf8" });
  for (const line of out.split("\n")) {
    const wt = line.startsWith("worktree ") && line.slice(9);
    if (!wt || wt === root) continue;
    const f = join(wt, ".supabase-local.json");
    if (existsSync(f)) claimed.add(JSON.parse(readFileSync(f, "utf8")).slot);
  }
  return claimed;
}

async function ensureSlot() {
  if (existsSync(stateFile)) return JSON.parse(readFileSync(stateFile, "utf8"));
  const claimed = slotsClaimedElsewhere();
  const slug = basename(root)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  let hash = 0;
  for (const ch of root) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = 0; i < SLOTS; i++) {
    const slot = (hash + i) % SLOTS;
    if (claimed.has(slot)) continue;
    const p = portsFor(slot);
    if ((await listening(p.api)) || (await listening(p.db)) || (await listening(p.shadow))) continue;
    const state = { slot, projectId: `rs-${slug}-${slot}` };
    writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n");
    return state;
  }
  throw new Error(`no free Supabase slot among ${SLOTS}`);
}

function writeEnvLocal(env) {
  const file = join(root, ".env.local");
  const current = existsSync(file)
    ? readFileSync(file, "utf8")
    : existsSync(join(root, ".env.example"))
      ? readFileSync(join(root, ".env.example"), "utf8")
      : "";
  const status = spawnSync("supabase", ["status", "-o", "env"], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  if (status.status !== 0) return;
  const s = Object.fromEntries([...status.stdout.matchAll(/^([A-Z_]+)="(.*)"$/gm)].map((m) => [m[1], m[2]]));
  const values = {
    NEXT_PUBLIC_SUPABASE_URL: s.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: s.PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: s.SECRET_KEY,
    DATABASE_URL: s.DB_URL,
  };
  let text = current;
  for (const [key, value] of Object.entries(values)) {
    if (!value) continue;
    const line = `${key}=${value}`;
    text = new RegExp(`^${key}=.*$`, "m").test(text)
      ? text.replace(new RegExp(`^${key}=.*$`, "m"), line)
      : `${text.trimEnd()}\n${line}\n`;
  }
  // Local-only defaults so seeds and tests work in a fresh worktree.
  if (!/^SEED_USER_PASSWORD=.+$/m.test(text))
    text = text.replace(/^SEED_USER_PASSWORD=.*$/m, "").trimEnd() + "\nSEED_USER_PASSWORD=stock-dev-1234\n";
  if (!/^POS_WEBHOOK_SECRET=.+$/m.test(text)) text = text.trimEnd() + "\nPOS_WEBHOOK_SECRET=dev-pos-secret\n";
  writeFileSync(file, text);
}

const { slot, projectId } = await ensureSlot();
const ports = portsFor(slot);
const env = {
  ...process.env,
  SUPABASE_PROJECT_ID: projectId,
  SUPABASE_API_PORT: String(ports.api),
  SUPABASE_DB_PORT: String(ports.db),
  SUPABASE_DB_SHADOW_PORT: String(ports.shadow),
};

const args = process.argv.slice(2);
if (args[0] === "env") {
  console.log(JSON.stringify({ slot, projectId, ...ports }, null, 2));
  process.exit(0);
}
if (args[0] === "start")
  args.push("-x", "studio,imgproxy,inbucket,meta,realtime,storage,edge-runtime,analytics,vector");

// `supabase test db` (CLI 2.107) ignores SUPABASE_PROJECT_ID when picking the docker
// network, so run pg_prove ourselves on this worktree's network.
if (args[0] === "test" && args[1] === "db") {
  const db = `supabase_db_${projectId}`;
  const docker = (a, opts = {}) => spawnSync("docker", a, { stdio: "inherit", ...opts }).status;
  if (
    docker([
      "exec",
      db,
      "psql",
      "-qU",
      "postgres",
      "-c",
      "create extension if not exists pgtap with schema extensions",
    ]) !== 0
  )
    process.exit(1);
  const files = args.slice(2).filter((a) => !a.startsWith("-"));
  const targets = files.length ? files.map((f) => `/tests/${basename(f)}`) : ["/tests"];
  process.exit(
    docker([
      "run",
      "--rm",
      "--network",
      `supabase_network_${projectId}`,
      "-v",
      `${join(root, "supabase/tests")}:/tests:ro`,
      "-e",
      "PGPASSWORD=postgres",
      "public.ecr.aws/supabase/pg_prove:3.36",
      "pg_prove",
      "--ext",
      ".sql",
      "-r",
      "-h",
      db,
      "-U",
      "postgres",
      "-d",
      "postgres",
      ...targets,
    ]),
  );
}

// `supabase gen types --local` has the same project-id problem: run postgres-meta
// (the image the CLI uses) on this worktree's network and print the types to stdout.
if (args[0] === "gen" && args[1] === "types") {
  const schemas = args.includes("--schema") ? args[args.indexOf("--schema") + 1] : "public";
  const out = spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "--network",
      `supabase_network_${projectId}`,
      "-e",
      `PG_META_DB_URL=postgresql://postgres:postgres@supabase_db_${projectId}:5432/postgres`,
      "-e",
      "PG_META_GENERATE_TYPES=typescript",
      "-e",
      `PG_META_GENERATE_TYPES_INCLUDED_SCHEMAS=${schemas}`,
      "-e",
      "PG_META_GENERATE_TYPES_DETECT_ONE_TO_ONE_RELATIONSHIPS=true",
      "public.ecr.aws/supabase/postgres-meta:v0.96.6",
      "node",
      "dist/server/server.js",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 },
  );
  if (out.status === 0) process.stdout.write(out.stdout);
  process.exit(out.status ?? 1);
}

const run = spawnSync("supabase", args, { cwd: root, env, stdio: "inherit" });
if (run.status === 0 && (args[0] === "start" || args[0] === "status")) writeEnvLocal(env);
process.exit(run.status ?? 1);
