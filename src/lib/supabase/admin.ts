import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client. BYPASSES RLS.
 *
 * Use ONLY for tightly-scoped server operations that have already been
 * authorized at the route boundary (e.g. writing the encrypted Gmail refresh
 * token, logging an inference, fetching a signed URL on the user's behalf
 * after we've verified document ownership).
 *
 * The "server-only" import + the env validation make this unreachable from
 * client bundles. NEVER export this client through a Server Action that
 * accepts arbitrary input.
 */
let _admin: ReturnType<typeof createClient<Database>> | null = null;

export function adminSupabase() {
  if (_admin) return _admin;
  const env = serverEnv();
  _admin = createClient<Database>(publicEnv.supabaseUrl, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return _admin;
}
