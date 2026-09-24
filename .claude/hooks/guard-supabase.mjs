#!/usr/bin/env node
// PreToolUse (mcp__supabase__.*|Bash): the remote Supabase project is shared by every
// workspace, so anything that writes to it asks the user first. Read-only calls pass.
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8"));
const tool = input.tool_name ?? "";

function ask(reason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason } }));
  process.exit(0);
}

if (tool === "Bash") {
  const cmd = input.tool_input?.command ?? "";
  if (/\bsupabase\s+(db\s+push|db\s+reset\b[^\n;&|]*--linked|link\b|migration\s+repair|functions\s+deploy|secrets\s+set)/.test(cmd)) {
    ask("This supabase CLI command changes the shared remote project jgdmggsvfpnvjlbvcpca.");
  }
  process.exit(0);
}

const action = tool.replace(/^mcp__supabase__/, "");
const writes = new Set([
  "apply_migration", "deploy_edge_function",
  "create_branch", "delete_branch", "merge_branch", "reset_branch", "rebase_branch",
  "create_project", "pause_project", "restore_project", "confirm_cost",
]);
if (writes.has(action)) ask(`Supabase ${action} changes the shared remote project.`);

if (action === "execute_sql") {
  const sql = String(input.tool_input?.query ?? "")
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .toLowerCase();
  const readOnly = /^\s*(select|with|explain|show|table)\b/.test(sql) &&
    !/\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|comment|vacuum|copy|call|do|set|reset|lock|refresh)\b/.test(sql);
  if (!readOnly) ask("This SQL may write to the shared remote database. Schema changes belong in a migration applied locally.");
}
