import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

/**
 * Service-role client that bypasses RLS. Only for trusted server code that has no user
 * session (the POS webhook, admin user provisioning). Everything user-facing goes through
 * `createClient()` in ./server so RLS and the domain functions' role checks apply.
 */
export function createAdminClient() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
