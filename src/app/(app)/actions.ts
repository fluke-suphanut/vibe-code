"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { SITE_COOKIE } from "@/lib/site";

/** Switch the working site. Only accessible sites (or "all" for multi-site users) are accepted. */
export async function chooseSite(form: FormData): Promise<void> {
  const user = await requireUser();
  const code = String(form.get("site") ?? "");
  const allowed = code === "all" ? user.sites.length > 1 : user.sites.some((s) => s.code === code);
  if (!allowed) return;
  (await cookies()).set(SITE_COOKIE, code, { path: "/", sameSite: "lax", httpOnly: true });
  revalidatePath("/", "layout");
}
