import { parseEnv, type ApiEnv } from "./config/env";
import { createAdminClient } from "./lib/supabase/admin";
import { buildApp } from "./app";

async function main(): Promise<void> {
  const env = parseEnv();
  const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

  if (!configured && !env.API_ALLOW_UNCONFIGURED) {
    console.error(
      "FATAL SUPABASE_NOT_CONFIGURED: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or set API_ALLOW_UNCONFIGURED=1 for a health-only preview.",
    );
    process.exit(1);
  }

  const supabase = configured ? createAdminClient(env) : (createAdminClient({
    ...env,
    SUPABASE_URL: env.SUPABASE_URL ?? "https://invalid.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY ?? "placeholder",
  }) as never);

  const app = await buildApp({ env, supabase });
  await app.listen({ host: env.API_HOST, port: env.API_PORT });

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
