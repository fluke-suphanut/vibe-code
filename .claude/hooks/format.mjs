#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): run the project's Prettier on the edited file.
// No-op until ticket 01 installs Prettier; respects .prettierignore.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8"));
const file = input.tool_input?.file_path;
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const prettier = join(root, "node_modules/.bin/prettier");

if (file && existsSync(file) && existsSync(prettier) && /\.(ts|tsx|js|jsx|mjs|cjs|json|css|md)$/.test(file)) {
  try {
    execFileSync(prettier, ["--write", "--log-level", "warn", file], { cwd: root, stdio: "ignore", timeout: 20000 });
  } catch {
    // Formatting is best effort; lint in the Stop/verify step catches real problems.
  }
}
