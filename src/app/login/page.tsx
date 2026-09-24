import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { DEMO_ACCOUNTS, demoLoginEnabled } from "@/lib/demo-login";
import { LOGIN_HERO } from "@/lib/images";
import Link from "next/link";
import { BrandPanel } from "./brand-panel";
import { Notice } from "@/components/ui";
import { DemoAccounts } from "./demo-accounts";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { next, demo } = await searchParams;
  const nextPath = typeof next === "string" ? next : "/";

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <BrandPanel heroImage={LOGIN_HERO} />
      <section className="flex items-start justify-center px-4 py-10 md:px-12 lg:items-center lg:py-16">
        <div className="w-full max-w-md">
          <h2 className="login-rise text-heading-sm" style={{ "--d": "200ms" } as CSSProperties}>
            เข้าสู่ระบบ
          </h2>
          <p className="login-rise mt-2 mb-8" style={{ "--d": "280ms" } as CSSProperties}>
            ใช้อีเมลที่ได้รับจากผู้ดูแลระบบ
          </p>
          <div className="login-rise" style={{ "--d": "380ms" } as CSSProperties}>
            {demo === "failed" && (
              <Notice tone="critical">เข้าสู่ระบบเดโมไม่สำเร็จ ลองรัน pnpm db:reset แล้วกดใหม่</Notice>
            )}
            <LoginForm next={nextPath} />
          </div>
          {demoLoginEnabled() && <DemoAccounts accounts={DEMO_ACCOUNTS} next={nextPath} />}
          <p className="mt-10 text-[12px] text-ink-subtle">
            รูปภาพจาก Wikimedia Commons ·{" "}
            <Link href="/credits" className="underline underline-offset-4 hover:text-ink">
              เครดิตรูปภาพ
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
