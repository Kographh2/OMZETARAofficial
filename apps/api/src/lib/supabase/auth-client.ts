import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnv } from "../../config/env";

/**
 * Client used only for Supabase Auth flows (login/refresh). It uses the public
 * anon key and never the service-role key. The desktop app does not receive
 * this key; it only receives the tokens returned by the API.
 */
export function createAuthClient(env: ApiEnv): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY are required for auth flows.");
  }

  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}