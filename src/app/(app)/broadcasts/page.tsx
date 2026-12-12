import type { Metadata } from "next";
import Link from "next/link";
import { CheckCheck, Megaphone, Send } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import type { Broadcast } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import {
  createTenantBroadcastAction,
  markAllBroadcastsReadAction,
  markBroadcastReadAction,
} from "../broadcast-actions";

export const metadata: Metadata = { title: "Pesan" };

const TONES: Record<Broadcast["severity"], "info" | "warning" | "danger"> = {
  info: "info",
  warning: "warning",
  critical: "danger",
};

const SEVERITY_LABELS: Record<Broadcast["severity"], string> = {
  info: "Informasi",
  warning: "Penting",
  critical: "Mendesak",
};

export default async function BroadcastsPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const context = await requireTenantContext();
  const params = await searchParams;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("broadcasts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  const now = Date.now();
  const broadcasts = ((data ?? []) as Broadcast[]).filter(
    (broadcast) => !broadcast.expires_at || new Date(broadcast.expires_at).getTime() > now,
  );

  const [{ data: readRows }, readCounts] = await Promise.all([
    supabase
      .from("broadcast_reads")
      .select("broadcast_id, read_at")
      .eq("user_id", context.user.id),
    context.isAdmin
      ? (async () => {
          const ids = broadcasts.filter((broadcast) => broadcast.scope === "tenant").map((broadcast) => broadcast.id);
          if (ids.length === 0) return new Map<string, number>();
          const admin = createAdminClient();
          const { data: rows } = await admin
            .from("broadcast_reads")
            .select("broadcast_id")
            .in("broadcast_id", ids);
          const counts = new Map<string, number>();
          for (const row of rows ?? []) {
            counts.set(row.broadcast_id, (counts.get(row.broadcast_id) ?? 0) + 1);
          }
          return counts;
        })()
      : Promise.resolve(new Map<string, number>()),
  ]);

  const readMap = new Map((readRows ?? []).map((row) => [row.broadcast_id, row.read_at as string]));
  const unread = broadcasts.filter((broadcast) => !readMap.has(broadcast.id)).length;

  return (
    <>
      <PageHeader
        title="Pesan"
        description="Pengumuman platform dan pesan internal toko. Pesan platform hanya untuk admin toko."
        actions={
          <form action={markAllBroadcastsReadAction}>
            <SubmitButton variant="secondary" size="sm" pendingLabel="Memproses…">
              <CheckCheck className="h-3.5 w-3.5" /> Tandai semua dibaca
            </SubmitButton>
          </form>
        }
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">
          {params.notif}
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="danger" className="mb-4">
          Pesan gagal dimuat. Terapkan migrasi 0011 dan periksa kebijakan akses.
        </Alert>
      ) : null}

      <div className={cn("grid gap-4", context.isAdmin ? "lg:grid-cols-[1fr_360px]" : "")}>
        <Card>
          <CardHeader
            title="Kotak masuk"
            description={`${broadcasts.length} pesan aktif${unread > 0 ? ` · ${unread} belum dibaca` : ""}`}
            action={unread > 0 ? <Badge tone="accent">{unread} baru</Badge> : <Badge tone="positive">Semua dibaca</Badge>}
          />
          {broadcasts.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title="Belum ada pesan"
              description="Pengumuman dari platform dan pesan admin toko akan muncul di sini."
            />
          ) : (
            <ul className="divide-y divide-line">
              {broadcasts.map((broadcast) => {
                const readAt = readMap.get(broadcast.id);
                const count = readCounts.get(broadcast.id);
                return (
                  <li key={broadcast.id} className={cn("px-4 py-3.5", !readAt ? "bg-accent-soft/20" : "")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={TONES[broadcast.severity]}>{SEVERITY_LABELS[broadcast.severity]}</Badge>
                          <Badge tone={broadcast.scope === "platform" ? "ink" : "neutral"}>
                            {broadcast.scope === "platform" ? "Platform" : "Toko"}
                          </Badge>
                          {!readAt ? <Badge tone="accent">Belum dibaca</Badge> : null}
                        </div>
                        <h2 className="mt-1.5 text-sm font-semibold text-ink">{broadcast.title}</h2>
                        <p className="mt-1 whitespace-pre-line text-[13px] leading-6 text-ink/80">{broadcast.body}</p>
                        <p className="mt-1.5 text-2xs text-muted">
                          {formatDateTime(broadcast.created_at)}
                          {broadcast.expires_at ? ` · berlaku s.d. ${formatDateTime(broadcast.expires_at)}` : ""}
                          {context.isAdmin && broadcast.scope === "tenant"
                            ? ` · dibaca ${count ?? 0} staf`
                            : ""}
                        </p>
                      </div>
                      {!readAt ? (
                        <form action={markBroadcastReadAction}>
                          <input type="hidden" name="broadcastId" value={broadcast.id} />
                          <SubmitButton variant="secondary" size="sm" pendingLabel="…">
                            Tandai dibaca
                          </SubmitButton>
                        </form>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-2xs text-positive">
                          <CheckCheck className="h-3 w-3" /> Dibaca
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {context.isAdmin ? (
          <aside>
            <Card>
              <CardHeader
                title="Kirim pesan ke staf"
                description="Pesan tampil di aplikasi untuk seluruh staf toko ini."
              />
              <form action={createTenantBroadcastAction} className="space-y-3 p-4">
                <Field label="Judul" htmlFor="title">
                  <input id="title" name="title" required minLength={3} maxLength={120} className="input-base" placeholder="Contoh: Stok cup menipis" />
                </Field>
                <Field label="Isi pesan" htmlFor="body" help="Maksimal 2.000 karakter.">
                  <textarea id="body" name="body" required minLength={3} maxLength={2000} rows={5} className="input-base resize-y" placeholder="Tulis instruksi atau informasi untuk staf." />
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
                <SubmitButton className="w-full" disabled={!context.access.canWrite} pendingLabel="Mengirim…">
                  <Send className="h-4 w-4" /> Kirim pesan
                </SubmitButton>
                {!context.access.canWrite ? (
                  <p className="text-2xs text-warning">Toko dalam mode terbatas. Pesan tidak dapat dikirim.</p>
                ) : null}
              </form>
            </Card>
            <p className="mt-2 px-1 text-2xs leading-5 text-muted">
              Pengumuman dari platform hanya dapat dibaca admin toko. Pesan toko dapat dibaca semua staf aktif.
            </p>
          </aside>
        ) : null}
      </div>

      <p className="mt-4 text-2xs leading-5 text-muted">
        Pesan aplikasi bersifat internal. Untuk pengumuman ke pelanggan, gunakan deskripsi toko atau kanal resmi lain.{" "}
        <Link href="/dashboard" className="text-accent hover:underline">
          Kembali ke ringkasan
        </Link>
      </p>
    </>
  );
}
