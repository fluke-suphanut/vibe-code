import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          setupFiles: ["tests/helpers/env.ts"],
          globalSetup: ["tests/helpers/global-setup.ts"],
          // Each test runs in its own rolled-back transaction, but files share one database.
          fileParallelism: false,
          testTimeout: 20000,
        },
      },
    ],
  },
});
