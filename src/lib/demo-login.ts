// One-click sign-in for local demos. Off unless DEMO_LOGIN=1, never in production, and
// only for mock-data users; the password stays on the server (SEED_USER_PASSWORD).
import { mock } from "../../mock-data";

type Env = { DEMO_LOGIN?: string; NODE_ENV?: string; SEED_USER_PASSWORD?: string };

const DEMO_CODES: { code: string; label: string }[] = [
  { code: "U-EXEC", label: "ผู้บริหาร" },
  { code: "U-ADMIN", label: "ผู้ดูแลระบบ" },
  { code: "U-DUAL", label: "จัดซื้อ + อนุมัติ" },
  { code: "U-APPROVER", label: "ผู้อนุมัติ" },
  { code: "U-WH", label: "คลังกลาง" },
  { code: "U-MGR-SIAM", label: "ผจก.สยาม" },
];

const MOCK_EMAILS = new Set(mock.master.users.map((u) => u.email));

export const DEMO_ACCOUNTS: { email: string; label: string }[] = DEMO_CODES.map(({ code, label }) => {
  const user = mock.master.users.find((u) => u.code === code);
  if (!user) throw new Error(`demo account ${code} is not a mock-data user`);
  return { email: user.email, label };
});

export function demoLoginEnabled(env: Env = process.env): boolean {
  return env.DEMO_LOGIN === "1" && env.NODE_ENV !== "production" && Boolean(env.SEED_USER_PASSWORD);
}

/** Credentials for a mock user when demo login is enabled, otherwise null. */
export function resolveDemoLogin(email: string, env: Env = process.env): { email: string; password: string } | null {
  if (!demoLoginEnabled(env) || !MOCK_EMAILS.has(email)) return null;
  return { email, password: env.SEED_USER_PASSWORD! };
}
