"use client";

import { useActionState, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { login, type LoginState } from "./actions";

const inputClass = "block min-h-12 w-full border border-hairline-mist bg-paper-white px-3 py-2 text-body-sm";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="next" value={next} />
      {/* Alternating between two identical keyframes restarts the shake on every failed
          attempt without remounting (and so clearing) the inputs. */}
      <div
        className={
          state.error ? `space-y-6 ${(state.attempt ?? 0) % 2 ? "login-shake" : "login-shake-alt"}` : "space-y-6"
        }
      >
        {state.error && <Notice tone="critical">{state.error}</Notice>}

        <label className="block">
          <span className="mb-2 block font-medium">อีเมล</span>
          <span className="login-field block">
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              defaultValue={state.email}
              className={inputClass}
            />
          </span>
        </label>

        <label className="block">
          <span className="mb-2 block font-medium">รหัสผ่าน</span>
          <span className="login-field relative block">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className={`${inputClass} pr-20`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-label={showPassword ? "ซ่อนอักขระ" : "แสดงอักขระ"}
              className="absolute inset-y-0 right-0 min-w-16 px-3 text-table font-medium hover:bg-buttery-highlight"
            >
              {showPassword ? "ซ่อน" : "แสดง"}
            </button>
          </span>
        </label>
      </div>

      <Button type="submit" disabled={pending} className="relative w-full overflow-hidden" aria-busy={pending}>
        {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        {pending && <span className="login-progress" aria-hidden="true" />}
      </Button>
    </form>
  );
}
