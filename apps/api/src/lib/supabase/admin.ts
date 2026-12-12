import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ApiEnv } from "../../config/env";

export type Supabase = SupabaseClient;

export function createAdminClient(env: ApiEnv): Supabase {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-omzetara-client": "omzetara-api" } },
  });
}
