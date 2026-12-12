import type { Metadata } from "next";
import { Megaphone, Send } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import type { Broadcast } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { createPlatformBroadcastAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Pengumuman platform" };

const TONES: Record<Broadcast["severity"], "info" | "warning" | "danger"> = {
  info: "info",
  warning: "warning",
  critical: "danger",
};

const LABELS: Record<Broadcast["severity"], string> = {
  info: "Informasi",
  warning: "Penting",
  critical: "Mendesak",
};

export default async function PlatformBroadcastsPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const admin = createAdminClient();
  const [{ data: broadcastData }, { data: tenantData }] = await Promise.all([
    admin
      .from("broadcasts")
      .select("*")
      .eq("scope", "platform")
      .order("created_at", { ascending: false })
      .limit(100),
    admin.from("tenants").select("id, name").order("name"),
  ]);
  const broadcasts = (broadcastData ?? []) as Broadcast[];
  const tenants = (tenantData ?? []) as Array<{ id: string; name: string }>;
  const tenantNames = new Map(tenants.map((tenant) => [tenant.id, tenant.name]));

  const ids = broadcasts.map((broadcast) => broadcast.id);
  const readCounts = new Map<string, number>();
  if (ids.length > 0) {
    const { data: reads } = await admin
      .from("broadcast_reads")
      .select("broadcast_id")
      .in("broadcast_id", ids);
    for (const row of reads ?? []) {
      readCounts.set(row.broadcast_id, (readCounts.get(row.broadcast_id) ?? 0) + 1);
    }
  }

  return (
    <>
      <PageHeader
        title="Pengumuman platform"
        description="Kirim pemberitahuan dalam aplikasi ke admin toko. Pesan tidak dikirim lewat email atau WhatsApp."
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">
          {params.notif}
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader
            title="Riwayat pengumuman"
            description={`${broadcasts.length} pengumuman platform terakhir`}
          />
          {broadcasts.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title="Belum ada pengumuman"
              description="Kirim pengumuman pertama untuk admin toko."
            />
          ) : (
            <ul className="divide-y divide-line">
              {broadcasts.map((broadcast) => (
                <li key={broadcast.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={TONES[broadcast.severity]}>{LABELS[broadcast.severity]}</Badge>
                    <Badge tone="neutral">
                      {broadcast.tenant_id
                        ? tenantNames.get(broadcast.tenant_id) ?? "Tenant"
                        : "Semua admin toko"}
                    </Badge>
                    {broadcast.expires_at ? (
                      <Badge tone="info">s.d. {formatDateTime(broadcast.expires_at)}</Badge>
                    ) : null}
                  </div>
                  <h2 className="mt-1.5 text-sm font-semibold text-ink">{broadcast.title}</h2>
                  <p className="mt-1 whitespace-pre-line text-[13px] leading-6 text-ink/80">
                    {broadcast.body}
                  </p>
                  <p className="mt-1.5 text-2xs text-muted">
                    {formatDateTime(broadcast.created_at)} · dibaca {readCounts.get(broadcast.id) ?? 0} admin
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <aside>
          <Card>
            <CardHeader
              title="Pengumuman baru"
              description="Hanya admin toko yang dapat membaca pesan platform."
            />
            <form action={createPlatformBroadcastAction} className="space-y-3 p-4">
              <Field label="Tujuan" htmlFor="tenantId">
                <select id="tenantId" name="tenantId" defaultValue="" className="input-base">
                  <option value="">Semua admin toko</option>
                  {tenants.map((tenant) => (
                    <option key={tenant.id} value={tenant.id}>
                      {tenant.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Judul" htmlFor="title">
                <input
                  id="title"
                  name="title"
                  required
                  minLength={3}
                  maxLength={120}
                  className="input-base"
                  placeholder="Contoh: Pemeliharaan layanan"
                />
              </Field>
              <Field label="Isi pesan" htmlFor="body" help="Maksimal 2.000 karakter.">
                <textarea
                  id="body"
                  name="body"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={6}
                  className="input-base resize-y"
                  placeholder="Tulis informasi, jadwal, atau instruksi untuk admin toko."
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Prioritas" htmlFor="severity">
                  <select id="severity" name="severity" defaultValue="info" className="input-base">
                    <option value="info">Informasi</option>
                    <option value="warning">Penting</option>
                    <option value="critical">Mendesak</option>
                  </select>
                </Field>
                <Field label="Berlaku s.d." htmlFor="expiresOn">
                  <input id="expiresOn" name="expiresOn" type="date" className="input-base" />
                </Field>
              </div>
              <SubmitButton className="w-full" pendingLabel="Mengirim…">
                <Send className="h-4 w-4" /> Kirim pengumuman
              </SubmitButton>
              <p className="text-2xs leading-5 text-muted">
                Untuk perubahan besar, sertakan dampak ke toko, waktu, dan tindakan yang perlu dilakukan.
              </p>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
