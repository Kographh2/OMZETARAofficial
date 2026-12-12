import "fastify";
import type { Supabase } from "../lib/supabase/admin";
import type { ApiEnv } from "../config/env";
import type { Principal, TenantContext } from "../lib/auth/context";

declare module "fastify" {
  interface FastifyRequest {
    principal?: Principal;
    tenantContext?: TenantContext;
    errorCode?: string;
    rawBody?: string;
  }
  interface FastifyInstance {
    supabase: Supabase;
    env: ApiEnv;
  }
}
