"use client";

import type { CSSProperties } from "react";
import { useFormStatus } from "react-dom";
import { demoLogin } from "./actions";

function ChipButton({ label, email }: { label: string; email: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      data-testid={`demo-${email}`}
      className="login-chip relative flex min-h-14 w-full flex-col items-start justify-center overflow-hidden border border-hairline-mist bg-paper-white px-4 py-2 text-left disabled:opacity-60"
    >
      <span className="font-medium">{label}</span>
      <span className="text-table text-aubergine-ink/70">{email.split("@")[0]}</span>
      {pending && <span className="login-progress" aria-hidden="true" />}
    </button>
  );
}

export function DemoAccounts({ accounts, next }: { accounts: { email: string; label: string }[]; next: string }) {
  return (
    <section
      aria-labelledby="demo-accounts"
      className="login-rise mt-12 border-t border-hairline-mist pt-8"
      style={{ "--d": "760ms" } as CSSProperties}
    >
      <h2 id="demo-accounts" className="mb-1 font-body text-body-sm font-medium">
        เดโม: เลือกบทบาท
      </h2>
      <p className="mb-4 text-table">กดครั้งเดียวเพื่อเข้าในนามบัญชีตัวอย่าง (เครื่อง local เท่านั้น)</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {accounts.map((a) => (
          <li key={a.email}>
            <form action={demoLogin}>
              <input type="hidden" name="email" value={a.email} />
              <input type="hidden" name="next" value={next} />
              <ChipButton label={a.label} email={a.email} />
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
