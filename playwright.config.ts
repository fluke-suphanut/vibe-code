import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import { existsSync, readFileSync } from "node:fs";

loadEnv({ path: ".env.local", quiet: true });

// Use this workspace's reserved dev-server port so parallel worktrees never collide.
const port = Number(
  process.env.PORT ?? (existsSync(".superset/.port") ? readFileSync(".superset/.port", "utf8").trim() : 3100),
);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  // One worker: specs share this worktree's database (some move stock and clean up after
  // themselves), and parallel agents already load the machine; more workers caused
  // sign-in and compile timeouts.
  workers: 1,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 } } },
  ],
  webServer: {
    command: `pnpm dev --port ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
