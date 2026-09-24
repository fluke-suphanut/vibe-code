import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS, demoLoginEnabled, resolveDemoLogin } from "./demo-login";

const on = { DEMO_LOGIN: "1", NODE_ENV: "development", SEED_USER_PASSWORD: "stock-dev-1234" };

describe("demo login", () => {
  it("offers the six demo roles in presentation order", () => {
    expect(DEMO_ACCOUNTS.map((a) => a.email)).toEqual([
      "exec@stock.test",
      "admin@stock.test",
      "dual@stock.test",
      "approver@stock.test",
      "warehouse@stock.test",
      "mgr.siam@stock.test",
    ]);
    expect(DEMO_ACCOUNTS.every((a) => a.label.length > 0)).toBe(true);
  });

  it("is enabled only with DEMO_LOGIN=1, outside production, with a seed password", () => {
    expect(demoLoginEnabled(on)).toBe(true);
    expect(demoLoginEnabled({ ...on, DEMO_LOGIN: undefined })).toBe(false);
    expect(demoLoginEnabled({ ...on, DEMO_LOGIN: "true" })).toBe(false);
    expect(demoLoginEnabled({ ...on, NODE_ENV: "production" })).toBe(false);
    expect(demoLoginEnabled({ ...on, SEED_USER_PASSWORD: "" })).toBe(false);
  });

  it("resolves credentials for a mock user when enabled", () => {
    expect(resolveDemoLogin("mgr.siam@stock.test", on)).toEqual({
      email: "mgr.siam@stock.test",
      password: "stock-dev-1234",
    });
  });

  it("refuses when disabled, and refuses any address that is not a mock user", () => {
    expect(resolveDemoLogin("mgr.siam@stock.test", { ...on, DEMO_LOGIN: undefined })).toBeNull();
    expect(resolveDemoLogin("mgr.siam@stock.test", { ...on, NODE_ENV: "production" })).toBeNull();
    expect(resolveDemoLogin("someone@example.com", on)).toBeNull();
    expect(resolveDemoLogin("", on)).toBeNull();
  });
});
