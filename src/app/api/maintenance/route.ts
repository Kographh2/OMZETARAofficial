import { createClient } from "@supabase/supabase-js";
import { getPublicSupabaseConfig } from "@/lib/config";
import { createServerSupabase } from "@/lib/supabase/server";
import { readMaintenance } from "@/lib/maintenance";

export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}
export async function GET(request: Request) {
  const config = getPublicSupabaseConfig();
  if (config) {
    const auth = request.headers.get("authorization");
    // The database validates the bearer token and derives the role from auth.uid().
    const db = auth
      ? createClient(config.url, config.anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: auth } },
        })
      : await createServerSupabase();
    const result = await readMaintenance(db);
    if (result) return Response.json(result, { headers });
    if (auth) {
      const fallback = await readMaintenance(
        createClient(config.url, config.anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      );
      if (fallback) return Response.json(fallback, { headers });
    }
  }
  return Response.json(
    { error: "Status belum dapat diperiksa." },
    { headers, status: 503 },
  );
}
