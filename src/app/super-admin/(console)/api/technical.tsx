import type { Metadata } from "next";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/layout";
import { requireSuperAdmin } from "@/lib/auth";
import { getApiBaseUrl } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/server";
import { ApiAdminClient } from "./api-dashboard";
import {
  callAdminApi,
  apiErrorMessage,
  type AdminApiRequest,
} from "@/lib/api-admin";
import type {
  ApiApplication,
  ApiCredential,
  ApiLog,
  ApiOverview,
  ApiRateLimit,
} from "@/lib/api-admin-types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "API platform" };

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

async function attempt<T>(path: string, request?: AdminApiRequest): Promise<Result<T>> {
  try {
    return { ok: true, data: await callAdminApi<T>(path, request) };
  } catch (error) {
    return { ok: false, message: apiErrorMessage(error) };
  }
}

export default async function PlatformApiPage() {
  await requireSuperAdmin();

  let apiBaseUrl = "";
  let baseError: string | null = null;
  try {
    apiBaseUrl = getApiBaseUrl();
  } catch (error) {
    baseError = apiErrorMessage(error);
  }

  const [health, overviewResult, applicationsResult, credentialsResult, logsResult, rateLimitsResult, docsResult, integrationsResult] =
    await Promise.all([
      attempt<{ status: string }>("/health"),
      attempt<ApiOverview>("/v1/admin/api/overview"),
      attempt<{ applications: ApiApplication[] }>("/v1/admin/api/applications"),
      attempt<{ credentials: ApiCredential[] }>("/v1/admin/api/credentials"),
      attempt<{ logs: ApiLog[]; total: number | null; limit: number; offset: number }>("/v1/admin/api/logs?limit=100"),
      attempt<{ limits: ApiRateLimit[] }>("/v1/admin/api/rate-limits"),
      attempt<unknown>("/v1/admin/api/docs"),
      attempt<unknown>("/v1/admin/api/integrations"),
    ]);

  const backendHealthy = health.ok && health.data.status === "ok";
  const backendError = backendHealthy
    ? null
    : health.ok
      ? "Endpoint /health merespons, tetapi status bukan ok."
      : health.message;

  const applications = applicationsResult.ok ? applicationsResult.data.applications : [];
  const credentials = credentialsResult.ok ? credentialsResult.data.credentials : [];
  const logs = logsResult.ok ? logsResult.data.logs : [];
  const rateLimits = rateLimitsResult.ok ? rateLimitsResult.data.limits : [];
  const overview = overviewResult.ok ? overviewResult.data : null;
  const overviewError = overviewResult.ok ? null : overviewResult.message;
  const docs = docsResult.ok ? docsResult.data : null;
  const docsError = docsResult.ok ? null : docsResult.message;
  const integrations = integrationsResult.ok ? integrationsResult.data : null;
  const integrationsError = integrationsResult.ok ? null : integrationsResult.message;

  const admin = createAdminClient();
  const { data: tenantData } = await admin.from("tenants").select("id, name, status").order("name");
  const tenants = (tenantData ?? []).map((tenant) => ({
    id: tenant.id,
    name: tenant.name,
    status: tenant.status,
  }));

  return (
    <>
      <PageHeader
        title="API platform"
        description="Kelola registry aplikasi, kredensial, log, rate limit, dokumentasi, dan integrasi backend API OMZETARA."
        actions={
          <Link
            href="/super-admin/api?technical=1"
            className="inline-flex items-center gap-1 rounded border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Muat ulang
          </Link>
        }
      />
      <ApiAdminClient
        overview={overview}
        overviewError={overviewError}
        applications={applications}
        credentials={credentials}
        logs={logs}
        rateLimits={rateLimits}
        docs={docs}
        docsError={docsError}
        integrations={integrations}
        integrationsError={integrationsError}
        tenants={tenants}
        apiBaseUrl={apiBaseUrl || baseError || "API_BASE_URL belum dikonfigurasi"}
        backendHealthy={backendHealthy}
        backendError={backendError}
      />
    </>
  );
}