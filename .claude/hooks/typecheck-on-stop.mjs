#!/usr/bin/env node
// Stop: when TypeScript files changed, run `pnpm typecheck` and send errors back
// to the agent before it hands over. No-op until ticket 01 adds the script.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
if (input.stop_hook_active) process.exit(0); // already sent back once; don't loop

const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const pkgPath = join(root, "package.json");
if (!existsSync(pkgPath) || !JSON.parse(readFileSync(pkgPath, "utf8")).scripts?.typecheck) process.exit(0);

const changed = execFileSync("git", ["-C", root, "status", "--porcelain"], { encoding: "utf8" });
if (!/\.(ts|tsx)$/m.test(changed)) process.exit(0);

const run = spawnSync("pnpm", ["-s", "typecheck"], { cwd: root, encoding: "utf8", timeout: 180000 });
if (run.status !== 0) {
  const out = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n").slice(-40).join("\n");
  console.error(`pnpm typecheck failed; fix these before finishing:\n${out}`);
  process.exit(2);
}
