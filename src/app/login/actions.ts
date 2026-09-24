"use server";

import { redirect } from "next/navigation";
import { resolveDemoLogin } from "@/lib/demo-login";
import { createClient } from "@/lib/supabase/server";

/**
 * `attempt` increases on every failure so the form can replay its error animation;
 * `email` is echoed back so the field keeps its value after React resets the form.
 */
export type LoginState = { error?: string; attempt?: number; email?: string };

const safeNext = (next: string) => (next.startsWith("/") && !next.startsWith("//") ? next : "/");

export async function login(prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/");
  const attempt = (prev.attempt ?? 0) + 1;
  if (!email || !password) return { error: "กรุณากรอกอีเมลและรหัสผ่าน", attempt, email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง", attempt, email };

  redirect(safeNext(next));
}

/** One-click demo sign-in (DEMO_LOGIN=1, local only). The password never reaches the browser. */
export async function demoLogin(form: FormData): Promise<void> {
  const next = safeNext(String(form.get("next") ?? "/"));
  const failed = `/login?demo=failed${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`;
  const credentials = resolveDemoLogin(String(form.get("email") ?? ""));
  if (!credentials) redirect(failed);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) redirect(failed);

  redirect(next);
}

export async function logout(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
