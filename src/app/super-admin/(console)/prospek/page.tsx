import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/feedback";
import { formatDateTime } from "@/lib/utils";
import { details, hosts } from "@/lib/outreach/server";
import { offer, maps } from "@/lib/outreach/content";
import { manage } from "./actions";
import ManualEmail from "./manual-email";
import Finder from "./finder";

export const metadata = { title: "Prospek UMKM" };
const states: Record<string, string> = {
  new: "Kontak baru",
  manual: "Dikirim manual · catatan admin",
  ready: "Siap dikirim",
  queued: "Dalam antrean",
  sending: "Mengirim",
  sent: "Diterima SMTP",
  failed: "Periksa SMTP",
  stopped: "Berhenti",
};
const notices: Record<string, string> = {
  add: "Kontak tersimpan. Pilih Email manual untuk menyiapkan penawaran.",
  manual: "Pengiriman manual dicatat. Kontak ini tidak masuk antrean SMTP.",
  sender: "Koneksi SMTP terverifikasi dan tersimpan di Vault.",
  smtp: "Koneksi SMTP gagal. Periksa server, port dan kredensial pengirim.",
  stop: "Pengiriman berikutnya dihentikan.",
  consent: "Izin dicatat. Kontak bisa dipilih untuk pengiriman.",
  error: "Gagal menyimpan. Periksa migrasi, Vault dan pg_net.",
  invalid: "Periksa isian, konfigurasi HTTPS, izin dan jumlah pilihan.",
  unchanged:
    "Tidak ada perubahan. Periksa kontak ganda, status izin atau batas pengiriman.",
  send: "Pengiriman dijadwalkan. Muat ulang untuk memeriksa hasil.",
};
const path = "/super-admin/prospek";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    result?: string;
    page?: string;
    state?: string;
    q?: string;
  }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const page = Math.min(10000, Math.max(1, parseInt(params.page || "1") || 1));
  const filter =
    params.state && Object.hasOwn(states, params.state) ? params.state : "";
  const term = (params.q || "")
    .replace(/[^\p{L}\p{N} @.+_-]/gu, "")
    .slice(0, 254);
  const url =
    path + "?state=" + filter + "&q=" + encodeURIComponent(term) + "&page=";
  const db = createAdminClient();
  let list = db
    .from("business_leads")
    .select(
      "id,business,email,phone,website,city,source,state,consent_at,queued_at,sent_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (filter) list = list.eq("state", filter);
  if (term.includes("@")) list = list.eq("email", term.toLowerCase());
  else if (term)
    list = list.or(
      "business.ilike.%" +
        term +
        "%,city.ilike.%" +
        term +
        "%,email.ilike.%" +
        term +
        "%",
    );
  const [rows, smtp, config] = await Promise.all([
    list.range((page - 1) * 20, page * 20 - 1),
    db.from("outreach_sender").select("sender,host").maybeSingle(),
    details(),
  ]);
  const preview = config
    ? offer({
        ...config,
        business: "[Nama Usaha]",
        reply: config.reply || smtp.data?.sender || "[Email pengirim]",
      })
    : null;
  const result = params.result || "";
  const ready =
    rows.data?.some((r) => r.state === "ready") && smtp.data && config;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Prospek UMKM"
        description="Simpan usaha ke daftar, tulis email satu per satu, atau siapkan kampanye untuk kontak yang sudah memberi izin."
      />
      {(rows.error || smtp.error) && (
        <Alert tone="danger">
          Data belum tersedia. Periksa migrasi 0040, 0041 dan koneksi Supabase.
        </Alert>
      )}
      {Object.hasOwn(notices, result) && (
        <Alert
          tone={
            ["add", "manual", "consent", "sender", "send", "stop"].includes(
              result,
            )
              ? "success"
              : "warning"
          }
        >
          {notices[result]}
        </Alert>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Finder />
        <div className="space-y-4">
          <details open={!smtp.data} className="card-base p-5">
            <summary className="cursor-pointer font-semibold">
              Pengirim email{" "}
              <span className="ml-1 break-all text-xs font-normal text-muted">
                {smtp.data?.sender || "Belum terhubung"}
              </span>
            </summary>
            <p className="my-3 text-xs leading-5 text-muted">
              Gunakan akun SMTP khusus promosi. Kredensial disimpan di Supabase
              Vault. Pengaturan ini tidak mengubah email login.
            </p>
            <form action={manage} className="grid gap-3 text-sm">
              <input type="hidden" name="op" value="sender" />
              <div className="grid grid-cols-[1fr_90px] gap-2">
                <label className="min-w-0">
                  Server
                  <select
                    className="input-base"
                    name="host"
                    defaultValue={smtp.data?.host}
                  >
                    {hosts.map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Port
                  <select name="port" className="input-base">
                    <option>587</option>
                    <option>465</option>
                  </select>
                </label>
              </div>
              <label>
                Email pengirim
                <input
                  className="input-base"
                  name="sender"
                  type="email"
                  required
                  defaultValue={smtp.data?.sender}
                />
              </label>
              <label>
                Username SMTP
                <input
                  className="input-base"
                  name="user"
                  required
                  autoComplete="off"
                />
              </label>
              <label>
                Password SMTP
                <input
                  className="input-base"
                  name="password"
                  type="password"
                  required
                  autoComplete="new-password"
                />
              </label>
              <SubmitButton pendingLabel="Menguji koneksi…">
                Uji koneksi dan simpan
              </SubmitButton>
            </form>
          </details>
          <details className="card-base p-5">
            <summary className="cursor-pointer font-semibold">
              Pratinjau email ·{" "}
              {config?.months
                ? "Growth gratis " + config.months + " bulan"
                : "Tanpa promo"}
            </summary>
            {preview ? (
              <div className="mt-4 space-y-3 break-words text-sm leading-6">
                <b>{preview.subject}</b>
                <p className="whitespace-pre-wrap">{preview.body}</p>
                <small>
                  Tautan berhenti berlangganan ditambahkan otomatis.
                </small>
              </div>
            ) : (
              <p>Lengkapi WhatsApp penjualan di pengaturan platform.</p>
            )}
          </details>
        </div>
      </div>
      <section id="kontak" className="card-base scroll-mt-20 space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Daftar kontak ({rows.count ?? 0})</h2>
          <a className="text-sm text-accent" href={url + page}>
            Muat ulang
          </a>
        </div>
        <form className="flex flex-wrap items-center gap-2">
          <input
            className="input-base min-w-0 flex-1"
            name="q"
            aria-label="Cari kontak"
            placeholder="Nama, kota, atau email"
            defaultValue={term}
          />
          <select
            name="state"
            aria-label="Status"
            className="input-base max-w-52"
            defaultValue={filter}
          >
            <option value="">Semua status</option>
            {Object.entries(states).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="text-sm font-semibold text-accent">Cari</button>
        </form>
        {!rows.data?.length && (
          <p className="text-sm text-muted">
            Belum ada kontak untuk ditampilkan.
          </p>
        )}
        {rows.data?.map((r) => (
          <article
            key={r.id}
            className="grid items-start gap-3 border-t pt-4 text-sm md:grid-cols-[1fr_1fr_auto]"
          >
            <div className="min-w-0 break-words">
              <strong>{r.business}</strong>
              <p>
                {r.city} ·{" "}
                <a
                  className="text-accent"
                  href={maps(r.business + " " + r.city)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Peta ↗
                </a>
              </p>
              <p>{r.email}</p>
              <p>{r.phone}</p>
              <small className="text-muted">{r.source}</small>
            </div>
            <div>
              <p className="font-semibold">{states[r.state]}</p>
              {r.consent_at && (
                <small className="block">
                  Izin dicatat {formatDateTime(r.consent_at)}
                </small>
              )}
              {r.sent_at && (
                <small className="block">{formatDateTime(r.sent_at)}</small>
              )}
              {["queued", "sending"].includes(r.state) &&
                Date.now() - Date.parse(r.queued_at) > 600000 && (
                  <small>
                    Belum terkonfirmasi. Periksa log penyedia sebelum
                    menindaklanjuti.
                  </small>
                )}
              {["new", "ready"].includes(r.state) && (
                <ManualEmail id={r.id} business={r.business} />
              )}
              {r.state === "new" && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-accent">
                    Catat izin untuk kampanye SMTP
                  </summary>
                  <form action={manage} className="mt-2 grid gap-2">
                    <input type="hidden" name="op" value="consent" />
                    <input type="hidden" name="id" value={r.id} />
                    <label>
                      Referensi dan tanggal izin
                      <input
                        name="evidence"
                        className="input-base"
                        placeholder="Form demo #45, 30 Des 2026"
                        required
                        minLength={8}
                        maxLength={300}
                      />
                    </label>
                    <label>
                      <input type="checkbox" required name="permission" />{" "}
                      Pemilik alamat setuju menerima penawaran POS melalui
                      email.
                    </label>
                    <SubmitButton size="sm">Simpan izin</SubmitButton>
                  </form>
                </details>
              )}
              {r.state === "ready" && (
                <label className="mt-2 block">
                  <input
                    form="campaign"
                    type="checkbox"
                    name="ids"
                    value={r.id}
                  />{" "}
                  Pilih untuk dikirim
                </label>
              )}
            </div>
            {r.state !== "stopped" && (
              <form action={manage}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="op" value="stop" />
                <SubmitButton
                  size="sm"
                  variant="secondary"
                  confirmMessage="Hentikan penawaran ke alamat ini secara permanen?"
                >
                  Hentikan
                </SubmitButton>
              </form>
            )}
          </article>
        ))}
        <nav className="flex justify-between text-sm text-accent">
          {page > 1 && <Link href={url + (page - 1)}>Sebelumnya</Link>}
          {(rows.count ?? 0) > page * 20 && (
            <Link href={url + (page + 1)}>Berikutnya</Link>
          )}
        </nav>
        <form
          id="campaign"
          action={manage}
          className="space-y-3 border-t pt-4 text-sm"
        >
          <input type="hidden" name="op" value="send" />
          <p>
            Kampanye SMTP untuk kontak yang sudah memberi izin. Batas awal 20
            email per 24 jam. Pilihan berlaku untuk halaman ini.
          </p>
          <label className="block">
            <input type="checkbox" required name="confirm" /> Saya sudah
            memeriksa pratinjau dan izin penerima terpilih.
          </label>
          <SubmitButton
            disabled={!ready}
            confirmMessage="Kirim penawaran ke kontak yang dipilih?"
            pendingLabel="Menjadwalkan…"
          >
            Kirim penawaran terpilih
          </SubmitButton>
        </form>
      </section>
    </div>
  );
}
