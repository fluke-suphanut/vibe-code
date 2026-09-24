#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit|NotebookEdit): protect env files and frozen migrations.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, relative } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
if (!file) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const rel = relative(root, file);

function deny(reason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }));
  process.exit(0);
}

const name = basename(file);
if (/^\.env(\..+)?$/.test(name) && name !== ".env.example") {
  deny(`${rel} holds secrets and is copied into workspaces by .superset/setup.sh. Ask the user to change it; put new variable names in .env.example.`);
}

// A migration that exists on main is frozen: other workspaces and databases already ran it.
if (/^supabase\/migrations\/.+\.sql$/.test(rel)) {
  for (const ref of ["origin/main", "main"]) {
    try {
      execFileSync("git", ["-C", root, "cat-file", "-e", `${ref}:${rel}`], { stdio: "ignore" });
      deny(`${rel} is already on ${ref}, so it is frozen. Fix forward: run \`supabase migration new <verb_noun>\` and write the change there.`);
    } catch {
      // not on this ref
    }
  }
}
