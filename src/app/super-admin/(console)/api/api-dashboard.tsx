"use client";

import { useState, useActionState } from "react";
import {
  Check,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  ServerCog,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Field } from "@/components/ui/layout";
import {
  createApplicationAction,
  createCredentialAction,
  rotateCredentialAction,
  revokeCredentialAction,
  loadCredentialUsageAction,
  updateRateLimitsAction,
  runApiRequestAction,
} from "./actions";
import type {
  ActionState,
  ApiApplication,
  ApiCredential,
  ApiLog,
  ApiOverview,
  ApiRateLimit,
} from "@/lib/api-admin-types";
import { idleActionState } from "@/lib/api-admin-types";

const applicationTypes = [
  "pos_web",
  "pos_desktop",
  "pos_tablet",
  "customer_display",
  "storefront",
  "internal",
  "third_party",
] as const;

const dimensions = ["ip", "credential", "application", "tenant", "endpoint"] as const;

function statusTone(status: string): "positive" | "warning" | "danger" | "neutral" {
  if (["active", "ok", "healthy"].includes(status)) return "positive";
  if (["revoked", "suspended", "error", "failed"].includes(status)) return "danger";
  if (["pending", "warning", "degraded"].includes(status)) return "warning";
  return "neutral";
}

function Message({ state }: { state: ActionState }) {
  if (state.status === "idle") return null;
  if (state.status === "error") {
    return <div className="mt-3 rounded border border-danger/25 bg-dangerSoft px-3 py-2 text-xs leading-5 text-danger">{state.message}</div>;
  }
  return (
    <div className="mt-3 rounded border border-positive/25 bg-positiveSoft px-3 py-2 text-xs leading-5 text-positive">
      {state.message}
      {state.secret ? (
        <div className="mt-2 rounded bg-white/70 p-2 font-mono text-[11px] break-all">{state.secret}</div>
      ) : null}
    </div>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Tersalin" : "Salin"}
    </Button>
  );
}

function CreateApplicationForm() {
  const [state, action, pending] = useActionState(createApplicationAction, idleActionState);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama aplikasi" htmlFor="appName">
          <input id="appName" name="name" required maxLength={120} className="input-base" placeholder="POS Web" />
        </Field>
        <Field label="Jenis aplikasi" htmlFor="appType">
          <select id="appType" name="type" className="input-base" defaultValue="pos_web">
            {applicationTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Scope aplikasi" htmlFor="appScopes" help="Pisahkan koma. Scope ini klaim aplikasi; credential tetap menentukan akses.">
        <input id="appScopes" name="allowedScopes" className="input-base" placeholder="tenants:read, orders:read" />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Daftarkan aplikasi
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

function CreateCredentialForm({
  applications,
  tenants,
}: {
  applications: ApiApplication[];
  tenants: Array<{ id: string; name: string; status: string }>;
}) {
  const [state, action, pending] = useActionState(createCredentialAction, idleActionState);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Aplikasi" htmlFor="credentialApplication">
          <select id="credentialApplication" name="applicationId" required className="input-base">
                    <option value="">Pilih aplikasi</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
                  </select>
        </Field>
        <Field label="Nama credential" htmlFor="credentialName">
          <input id="credentialName" name="name" required maxLength={120} className="input-base" placeholder="Production POS Web" />
        </Field>
      </div>
      <Field label="Scope credential" htmlFor="credentialScopes" help="Pisahkan koma. Minimal harus mencakup permission yang dibutuhkan aplikasi.">
        <input id="credentialScopes" name="scopes" className="input-base" placeholder="tenants:read, orders:read" />
      </Field>
      <Field label="Tenant yang diizinkan" htmlFor="credentialTenants" help="Pilih satu atau lebih tenant. Credential tidak otomatis mengakses semua tenant.">
        <select id="credentialTenants" name="allowedTenantIds" multiple required className="input-base h-auto min-h-[110px] py-2">
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name} ({tenant.status})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Kedaluwarsa" htmlFor="credentialExpires" help="Kosongkan tanpa batas waktu. Format lokal Jakarta.">
        <input id="credentialExpires" name="expiresAt" type="datetime-local" className="input-base" />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Buat credential
        </Button>
      </div>
      <Message state={state} />
      {state.status === "success" && state.secret ? (
        <div className="rounded border border-warning/30 bg-warningSoft p-3 text-xs leading-5 text-warning">
          <p className="font-semibold">API key hanya ditampilkan sekali.</p>
          <p className="mt-1">Simpan di secret manager atau lingkungan aplikasi sekarang. Kalau terlewat, rotasi credential.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="flex-1 break-all rounded bg-white/70 px-2 py-1 font-mono text-[11px]">{state.secret}</code>
            <CopyButton value={state.secret} />
          </div>
        </div>
      ) : null}
    </form>
  );
}

function CredentialTools({ credentials }: { credentials: ApiCredential[] }) {
  const [rotateState, rotateAction, rotatePending] = useActionState(rotateCredentialAction, idleActionState);
  const [revokeState, revokeAction, revokePending] = useActionState(revokeCredentialAction, idleActionState);
  const [usageState, usageAction, usagePending] = useActionState(loadCredentialUsageAction, idleActionState);

  return (
    <Card>
      <CardHeader
        title="Kelola credential"
        description="Rotasi membuat kredensial baru; credential lama langsung tidak berlaku. Cabut bila aplikasi dicabut atau kredensial bocor."
      />
      <div className="grid gap-4 p-4 lg:grid-cols-3">
        <form action={rotateAction} className="space-y-2">
          <Field label="Credential" htmlFor="rotateCredential">
            <select id="rotateCredential" name="credentialId" required className="input-base">
              <option value="">Pilih credential</option>
              {credentials.map((credential) => (
                <option key={credential.id} value={credential.id}>
                  {credential.name}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="secondary" disabled={rotatePending || credentials.length === 0}>
            {rotatePending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Rotasi sekarang
          </Button>
        </form>

        <form action={revokeAction} className="space-y-2">
          <Field label="Credential" htmlFor="revokeCredential">
            <select id="revokeCredential" name="credentialId" required className="input-base">
              <option value="">Pilih credential</option>
              {credentials.map((credential) => (
                <option key={credential.id} value={credential.id}>
                  {credential.name}
                </option>
              ))}
            </select>
          </Field>
          <SubmitButton
            variant="danger"
            disabled={revokePending || credentials.length === 0}
            pendingLabel="Mencabut…"
            confirmMessage="Cabut credential ini? Aplikasi yang memakai key akan kehilangan akses."
          >
            Cabut credential
          </SubmitButton>
        </form>

        <form action={usageAction} className="space-y-2">
          <Field label="Credential" htmlFor="usageCredential">
            <select id="usageCredential" name="credentialId" required className="input-base">
              <option value="">Pilih credential</option>
              {credentials.map((credential) => (
                <option key={credential.id} value={credential.id}>
                  {credential.name}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="secondary" disabled={usagePending || credentials.length === 0}>
            {usagePending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Lihat riwayat
          </Button>
        </form>
      </div>

      <Message state={rotateState} />
      <Message state={revokeState} />
      {usageState.status === "success" && Array.isArray(usageState.data) ? (
        <div className="border-t border-line p-4">
          <p className="mb-2 text-xs font-medium text-ink">Riwayat pemakaian (500 terakhir)</p>
          <LogTable logs={usageState.data as ApiLog[]} compact />
        </div>
      ) : null}
      {usageState.status === "error" ? <p className="px-4 pb-4 text-xs text-danger">{usageState.message}</p> : null}
    </Card>
  );
}

interface RateLimitRow {
  id?: string;
  dimension: "ip" | "credential" | "application" | "tenant" | "endpoint";
  limit: string;
  window_seconds: string;
  active: boolean;
  created_at?: string;
  updated_at?: string;
}

function RateLimitsEditor({ initial }: { initial: ApiRateLimit[] }) {
  const [rows, setRows] = useState<RateLimitRow[]>(
    initial.map((row) => ({
      id: row.id,
      dimension: row.dimension,
      limit: String(row.limit),
      window_seconds: String(row.window_seconds),
      active: row.active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    })),
  );
  const [state, action, pending] = useActionState(updateRateLimitsAction, idleActionState);

  const payload = JSON.stringify({
    limits: rows.map((row) => ({
      dimension: row.dimension,
      limit: Number(row.limit),
      window_seconds: Number(row.window_seconds),
      active: row.active,
    })),
  });

  return (
    <Card>
      <CardHeader
        title="Rate limit"
        description="Aturan di sini disimpan di platform. Endpoint tester dan API memakai batas global; aturan tabel dokumentasikan konfigurasi."
        action={<Badge>{rows.length} aturan</Badge>}
      />
      <form action={action} className="space-y-3 p-4">
        <input type="hidden" name="limits" value={payload} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                <th className="px-3 py-2 font-medium">Dimensi</th>
                <th className="px-3 py-2 font-medium">Limit</th>
                <th className="px-3 py-2 font-medium">Window (detik)</th>
                <th className="px-3 py-2 font-medium">Aktif</th>
                <th className="px-3 py-2"><span className="sr-only">Hapus</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row, index) => (
                <tr key={`${row.dimension}-${index}`}>
                  <td className="px-3 py-2">
                    <select
                      className="input-base h-9"
                      value={row.dimension}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item, rowIndex) =>
                            rowIndex === index ? { ...item, dimension: event.target.value as typeof row.dimension } : item,
                          ),
                        )
                      }
                    >
                      {dimensions.map((dimension) => (
                        <option key={dimension} value={dimension}>
                          {dimension}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className="input-base h-9 w-24"
                      type="number"
                      min={1}
                      value={row.limit}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item, rowIndex) =>
                            rowIndex === index ? { ...item, limit: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className="input-base h-9 w-28"
                      type="number"
                      min={1}
                      max={86400}
                      value={row.window_seconds}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item, rowIndex) =>
                            rowIndex === index ? { ...item, window_seconds: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={row.active}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item, rowIndex) =>
                            rowIndex === index ? { ...item, active: event.target.checked } : item,
                          ),
                        )
                      }
                      className="h-4 w-4"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}>
                      Hapus
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setRows((current) => [...current, { dimension: "ip", limit: "600", window_seconds: "60", active: true }])}>
            Tambah aturan
          </Button>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Simpan rate limit
            </Button>
          </div>
        </div>
      </form>
      <Message state={state} />
    </Card>
  );
}

function ApiTester() {
  const [state, action, pending] = useActionState(runApiRequestAction, idleActionState);
  return (
    <Card>
      <CardHeader
        title="Uji endpoint API"
        description="GET-only untuk /v1/admin/api/ dan /v1/health. Cocok untuk memeriksa status, autentikasi, dan respons tanpa membuat perubahan."
        action={<ServerCog className="h-4 w-4 text-muted" />}
      />
      <form action={action} className="space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <Field label="Method" htmlFor="testMethod">
            <select id="testMethod" name="method" className="input-base" defaultValue="GET">
              <option>GET</option>
              <option>HEAD</option>
            </select>
          </Field>
          <Field label="Path" htmlFor="testPath" help="Contoh: /v1/admin/api/overview atau /v1/health">
            <input id="testPath" name="path" className="input-base font-mono text-xs" defaultValue="/v1/admin/api/overview" required />
          </Field>
        </div>
        <Field label="Body JSON" htmlFor="testBody" help="Khusus untuk endpoint yang menerima body; tester admin saat ini GET/HEAD.">
          <textarea id="testBody" name="body" rows={3} className="input-base font-mono text-xs" placeholder="{&quot;limit&quot;: 100}" />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Jalankan
          </Button>
        </div>
      </form>
      <Message state={state} />
      {state.status === "success" && state.data !== undefined ? (
        <pre className="mx-4 mb-4 max-h-[360px] overflow-auto rounded border border-line bg-paper p-3 text-2xs leading-5 text-ink">
          {JSON.stringify(state.data, null, 2)}
        </pre>
      ) : null}
    </Card>
  );
}

function LogTable({ logs, compact = false }: { logs: ApiLog[]; compact?: boolean }) {
  if (logs.length === 0) {
    return <p className="px-4 py-8 text-center text-xs text-muted">Belum ada log.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse text-sm ${compact ? "min-w-[760px]" : "min-w-[1000px]"}`}>
        <thead>
          <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
            <th className="px-4 py-2.5 font-medium">Waktu</th>
            <th className="px-4 py-2.5 font-medium">Request</th>
            <th className="px-4 py-2.5 font-medium">Metode</th>
            <th className="px-4 py-2.5 font-medium">Path</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">Durasi</th>
            <th className="px-4 py-2.5 font-medium">App / Credential</th>
            <th className="px-4 py-2.5 font-medium">Error</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {logs.map((log) => (
            <tr key={log.request_id} className="align-top">
              <td className="px-4 py-2.5 text-2xs text-muted">{new Date(log.created_at).toLocaleString("id-ID")}</td>
              <td className="max-w-[220px] truncate px-4 py-2.5 font-mono text-2xs text-ink" title={log.request_id}>
                {log.request_id}
              </td>
              <td className="px-4 py-2.5 text-xs">{log.method}</td>
              <td className="max-w-[260px] truncate px-4 py-2.5 text-xs text-ink" title={log.path}>
                {log.path}
              </td>
              <td className="px-4 py-2.5">
                <Badge tone={log.status >= 500 ? "danger" : log.status >= 400 ? "warning" : "positive"}>{log.status}</Badge>
              </td>
              <td className="px-4 py-2.5 text-xs tabular-nums text-muted">{log.duration_ms} ms</td>
              <td className="px-4 py-2.5 text-2xs text-muted">
                {log.app_id ?? "—"}
                {log.credential_id ? (
                  <>
                    <br />
                    {log.credential_id}
                  </>
                ) : null}
              </td>
              <td className="px-4 py-2.5 text-2xs text-danger">{log.error_code ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ApiAdminClient({
  overview,
  overviewError,
  applications,
  credentials,
  logs,
  rateLimits,
  docs,
  docsError,
  integrations,
  integrationsError,
  tenants,
  apiBaseUrl,
  backendHealthy,
  backendError,
}: {
  overview: ApiOverview | null;
  overviewError: string | null;
  applications: ApiApplication[];
  credentials: ApiCredential[];
  logs: ApiLog[];
  rateLimits: ApiRateLimit[];
  docs: unknown | null;
  docsError: string | null;
  integrations: unknown | null;
  integrationsError: string | null;
  tenants: Array<{ id: string; name: string; status: string }>;
  apiBaseUrl: string;
  backendHealthy: boolean;
  backendError: string | null;
}) {
  const appNames = new Map(applications.map((app) => [app.id, app.name]));
  const tenantNames = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={backendHealthy ? "positive" : "danger"}>
          {backendHealthy ? "API online" : "API tidak terjangkau"}
        </Badge>
        <code className="rounded border border-line bg-paper px-2 py-1 font-mono text-2xs text-muted">{apiBaseUrl}</code>
        {backendError ? <span className="text-2xs text-danger">{backendError}</span> : null}
      </div>

      {!backendHealthy ? (
        <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-dangerSoft p-3 text-xs leading-5 text-danger">
          <ServerCog className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Backend API platform tidak merespons. Pastikan proses `apps/api` berjalan di `{apiBaseUrl}` dan `API_BASE_URL`
            di web app mengarah ke sana. Data di bawah bisa kosong sambil backend mati.
          </p>
        </div>
      ) : null}

      {overviewError ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warningSoft p-3 text-xs leading-5 text-warning">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{overviewError}</p>
        </div>
      ) : null}

      {overview ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card-base px-4 py-3.5">
              <p className="text-2xs uppercase tracking-wider text-muted">Total request 24j</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{overview.total_requests}</p>
              <p className="text-2xs text-muted">{overview.truncated ? "Data dibatasi 20.000 baris" : "Termasuk request sukses dan gagal"}</p>
            </div>
            <div className="card-base px-4 py-3.5">
              <p className="text-2xs uppercase tracking-wider text-muted">Ketersediaan</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{overview.availability_percent}%</p>
              <p className="text-2xs text-muted">{overview.successful} sukses · {overview.server_errors} 5xx</p>
            </div>
            <div className="card-base px-4 py-3.5">
              <p className="text-2xs uppercase tracking-wider text-muted">Error 4xx</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{overview.client_errors}</p>
              <p className="text-2xs text-muted">{overview.client_errors} request klien</p>
            </div>
            <div className="card-base px-4 py-3.5">
              <p className="text-2xs uppercase tracking-wider text-muted">Waktu rata-rata</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-ink">{overview.average_response_time_ms} ms</p>
              <p className="text-2xs text-muted">Rentang {overview.window}</p>
            </div>
          </div>

          <Card>
            <CardHeader title="Traffic per endpoint" description="Endpoint paling banyak terlihat dalam jendela 24 jam." />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                    <th className="px-4 py-2.5 font-medium">Path</th>
                    <th className="px-4 py-2.5 text-right font-medium">Request</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {overview.top_endpoints.map(([path, count]) => (
                    <tr key={path}>
                      <td className="px-4 py-2.5 font-mono text-2xs text-ink">{path}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-xs">{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader
          title="Aplikasi API"
          description="Registry internal dan pihak ketiga. Jangan memberi kredensial Admin OMZETARA ke aplikasi client."
          action={<Badge>{applications.length} aplikasi</Badge>}
        />
        <div className="grid gap-4 border-t border-line p-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-2xs uppercase tracking-wider text-muted">
                  <th className="px-3 py-2 font-medium">Nama</th>
                  <th className="px-3 py-2 font-medium">Jenis</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {applications.map((app) => (
                  <tr key={app.id}>
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-medium text-ink">{app.name}</p>
                      <p className="font-mono text-2xs text-muted">{app.id}</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{app.type}</td>
                    <td className="px-3 py-2.5"><Badge tone={statusTone(app.status)}>{app.status}</Badge></td>
                    <td className="px-3 py-2.5 text-2xs text-muted">{new Date(app.created_at).toLocaleDateString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {applications.length === 0 ? <p className="py-6 text-center text-xs text-muted">Belum ada aplikasi terdaftar.</p> : null}
          </div>
          <CreateApplicationForm />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Kredensial API"
          description="Hash disimpan server; nilai asli hanya muncul saat dibuat atau dirotasi. Lihat riwayat pemakaian per credential."
          action={<Badge>{credentials.length} credential</Badge>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper text-left text-2xs uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Credential</th>
                <th className="px-4 py-2.5 font-medium">Aplikasi</th>
                <th className="px-4 py-2.5 font-medium">Tenant</th>
                <th className="px-4 py-2.5 font-medium">Terakhir dipakai</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {credentials.map((credential) => (
                <tr key={credential.id}>
                  <td className="px-4 py-2.5">
                    <p className="text-xs font-medium text-ink">{credential.name}</p>
                    <p className="font-mono text-2xs text-muted">{credential.id}</p>
                  </td>
                  <td className="px-4 py-2.5 text-xs">{appNames.get(credential.application_id) ?? "—"}</td>
                  <td className="px-4 py-2.5 text-2xs text-muted">
                    {credential.allowed_tenant_ids.length} tenant
                    <br />
                    {credential.allowed_tenant_ids.map((id) => tenantNames.get(id) ?? id.slice(0, 8)).join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-2xs text-muted">
                    {credential.last_used_at ? new Date(credential.last_used_at).toLocaleString("id-ID") : "Belum pernah"}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={credential.revoked_at ? "danger" : credential.expires_at && new Date(credential.expires_at) < new Date() ? "warning" : "positive"}>
                      {credential.revoked_at ? "revoked" : credential.expires_at && new Date(credential.expires_at) < new Date() ? "expired" : "active"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {credentials.length === 0 ? <p className="px-4 py-6 text-center text-xs text-muted">Belum ada credential.</p> : null}
        </div>
        <div className="border-t border-line">
          <CreateCredentialForm applications={applications} tenants={tenants} />
        </div>
      </Card>

      <CredentialTools credentials={credentials} />

      <Card>
        <CardHeader
          title="Log request API"
          description="Tanpa header sensitif. Lihat request_id untuk melacak satu percobaan."
          action={<Badge>{logs.length} baris</Badge>}
        />
        <LogTable logs={logs} />
      </Card>

      <RateLimitsEditor
        key={rateLimits.map((row) => `${row.id}:${row.limit}:${row.window_seconds}:${row.active}`).join("|")}
        initial={rateLimits}
      />

      <Card>
        <CardHeader title="Dokumentasi OpenAPI" description="Spesifikasi internal. Hanya dapat diakses Admin OMZETARA." />
        <pre className="max-h-[520px] overflow-auto border-t border-line p-4 text-2xs leading-5 text-ink">
          {docs ? JSON.stringify(docs, null, 2) : docsError ?? "Dokumentasi tidak tersedia."}
        </pre>
      </Card>

      <Card>
        <CardHeader title="Integrasi" description="Status konfigurasi tanpa menampilkan rahasia provider." />
        <pre className="max-h-[360px] overflow-auto border-t border-line p-4 text-2xs leading-5 text-ink">
          {integrations ? JSON.stringify(integrations, null, 2) : integrationsError ?? "Status integrasi tidak tersedia."}
        </pre>
      </Card>

      <ApiTester />
    </div>
  );
}