import { redirect } from "next/navigation";
import { Card } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-16">
      <h1 className="mb-2 text-center text-heading">ระบบสต็อก</h1>
      <p className="mb-12 text-center">คลังกลางและสาขา</p>
      <Card>
        <LoginForm next={typeof next === "string" ? next : "/"} />
      </Card>
    </main>
  );
}
