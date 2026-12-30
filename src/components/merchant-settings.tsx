import Link from "next/link";
import { ReceiverSettings } from "./receiver-settings";
import { createHash } from "node:crypto";
import { requireSuperAdmin } from "@/lib/auth";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { saveMerchant } from "@/lib/merchant-action";
import { PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/feedback";

const notices: Record<string, string> = {
  ok: "Pengaturan tersimpan. Kasir memeriksa ulang saat Online Pay dibuka.",
  failed: "Belum tersimpan. Periksa koneksi, hak akses dan migrasi.",
  stale: "Pengaturan sudah berubah. Tinjau versi terbaru sebelum menyimpan.",
  taken: "Proyek sudah terhubung ke toko lain.",
  config: "Periksa konfigurasi merchant, Partner ID dan private key RSA.",
  denied: "Akses ditolak. Periksa cabang dan lisensi.",
  limit: "Terlalu banyak perubahan. Coba lagi sebentar.",
};
type Query = { shop?: string; q?: string; result?: string; page?: string };
export async function MerchantSettings({
  platform = false,
  query,
}: {
  platform?: boolean;
  query: Query;
}) {
  const ctx = platform ? null : await requireTenantAdmin();
  if (platform) await requireSuperAdmin();
  const db = createAdminClient();
  const search = (query.q ?? "").replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 60);
  const page = Math.max(1, Math.min(10000, parseInt(query.page || "1") || 1));
  let list = db
    .from("tenants")
    .select("name,slug,status,merchant_channels(allow_qris,allow_va)", {
      count: "exact",
    })
    .order("name")
    .order("slug");
  if (search)
    list = list.or("name.ilike.%" + search + "%,slug.ilike.%" + search + "%");
  const shops = platform
    ? await list.range((page - 1) * 15, page * 15 - 1)
    : null;
  const slug = ctx?.tenant.slug || query.shop || shops?.data?.[0]?.slug;
  const { data: shop } = await db
    .from("tenants")
    .select("id,name,slug,status")
    .eq("slug", slug || "")
    .maybeSingle();
  if (shops?.error || (ctx && shop?.id !== ctx.tenant.id))
    return (
      <Alert tone="danger">
        Data toko tidak dapat dimuat. Periksa migrasi pembayaran.
      </Alert>
    );
  const [profile, locations, settings, owner] = await Promise.all([
    db
      .from("merchant_channels")
      .select("use_main,allow_qris,allow_va,web_qris,web_va,revision")
      .eq("tenant_id", shop?.id ?? "00000000-0000-0000-0000-000000000000")
      .maybeSingle(),
    db
      .from("branches")
      .select("id,name,is_active")
      .eq("tenant_id", shop?.id ?? "00000000-0000-0000-0000-000000000000")
      .order("name"),
    db
      .from("branch_channels")
      .select("branch_id,qris,va")
      .eq("tenant_id", shop?.id ?? "00000000-0000-0000-0000-000000000000"),
    platform
      ? db
          .from("merchant_channels")
          .select("use_main")
          .eq("use_main", true)
          .maybeSingle()
      : null,
  ]);
  const m = profile.data;
  const url =
    "/super-admin/merchant?q=" + encodeURIComponent(search) + "&page=";
  function controls(
    title: string,
    mode: "grant" | "main" | "direct" | "store",
    qr = false,
    va = false,
    branch?: string,
  ) {
    const setup = mode === "main" || mode === "direct";
    return (
      <form
        action={saveMerchant}
        className="space-y-4 border-t border-line py-5"
      >
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="mode" value={mode} />
        {branch && (
          <input
            type="hidden"
            name="branch"
            value={createHash("sha256").update(branch).digest("hex")}
          />
        )}
        {m && <input type="hidden" name="revision" value={m.revision} />}
        <h3 className="font-semibold">{title}</h3>
        {mode === "direct" && (
          <>
            <label className="block text-sm">
              Partner ID merchant
              <input
                name="partner"
                className="input-base mt-1"
                required
                autoComplete="off"
              />
            </label>
            <label className="block text-sm">
              Private key RSA · PEM atau Base64
              <textarea
                rows={4}
                spellCheck={false}
                name="key"
                autoComplete="off"
                className="input-base mt-1 min-h-24 font-mono"
                required
              />
            </label>
            <p className="text-xs text-muted">
              Kunci disimpan di Vault dan tidak ditampilkan kembali.
            </p>
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {(["qris", "va"] as const).map((k) => {
            const allow =
              platform || (k === "qris" ? m?.allow_qris : m?.allow_va);
            return (
              <label
                key={k}
                className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 has-[:checked]:border-accent has-[:checked]:bg-blue-50"
              >
                <span className="text-sm font-semibold">
                  {k === "qris" ? "QRIS" : "Virtual Account"}
                  <span className="mt-1 block text-xs font-normal text-muted">
                    {!allow
                      ? "Belum diizinkan"
                      : platform
                        ? "Izin untuk toko"
                        : "Izin tersedia"}
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  name={k}
                  disabled={!allow}
                  defaultChecked={k === "qris" ? qr : va}
                  className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-300 transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform checked:bg-accent checked:after:translate-x-5 disabled:cursor-not-allowed disabled:opacity-40"
                />
              </label>
            );
          })}
        </div>
        {setup && (
          <p className="text-sm text-muted">
            Pastikan toko dan proyek sudah benar. Proyek tidak dapat diganti
            dari halaman ini.
          </p>
        )}
        {setup && (
          <label className="block text-sm">
            <input required name="confirm" type="checkbox" />{" "}
            {mode === "main"
              ? "Toko ini milik merchant utama. Hanya satu toko dapat terhubung ke akun utama."
              : "Proyek ini disetujui untuk menerima pembayaran langsung ke rekening merchant toko ini."}
          </label>
        )}
        <SubmitButton pendingLabel="Menyimpan…">
          {setup
            ? "Hubungkan dan simpan izin"
            : platform
              ? "Simpan izin"
              : "Simpan metode"}
        </SubmitButton>
      </form>
    );
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title={platform ? "Merchant & pembayaran" : "Metode pembayaran"}
        description={
          platform
            ? "Pilih toko untuk memberikan izin. Admin Toko mengaktifkan metode di web dan tiap cabang."
            : "Aktifkan metode yang sudah diizinkan Admin OMZETARA. Perubahan berlaku untuk tagihan baru."
        }
      />
      {query.result &&
        Object.prototype.hasOwnProperty.call(notices, query.result) && (
          <Alert tone={query.result === "ok" ? "success" : "danger"}>
            {notices[query.result]}
          </Alert>
        )}
      <div
        className={
          platform
            ? "grid items-start gap-5 xl:grid-cols-[320px_1fr]"
            : "max-w-3xl"
        }
      >
        {platform && (
          <aside className="card-base min-w-0 p-4">
            <form className="flex gap-2">
              <input
                name="q"
                defaultValue={search}
                placeholder="Nama atau slug toko"
                aria-label="Cari toko"
                className="input-base min-w-0"
              />
              <button className="text-sm font-semibold text-accent">
                Cari
              </button>
            </form>
            <p className="py-3 text-xs text-muted">{shops?.count} toko</p>
            {shops?.data?.map((s) => {
              const f = Array.isArray(s.merchant_channels)
                ? s.merchant_channels[0]
                : s.merchant_channels;
              return (
                <Link
                  key={s.slug}
                  className={
                    "block break-words rounded p-3 text-sm " +
                    (slug === s.slug
                      ? "bg-blue-50 text-accent"
                      : "hover:bg-paper")
                  }
                  href={url + page + "&shop=" + encodeURIComponent(s.slug)}
                >
                  <strong>{s.name}</strong>
                  <small className="block text-muted">
                    /{s.slug} ·{" "}
                    {f
                      ? [f.allow_qris && "QRIS", f.allow_va && "VA"]
                          .filter(Boolean)
                          .join(" + ") || "Izin nonaktif"
                      : "Belum terhubung"}
                  </small>
                </Link>
              );
            })}
            <div className="flex justify-between pt-3 text-sm text-accent">
              {page > 1 && <Link href={url + (page - 1)}>Sebelumnya</Link>}
              {(shops?.count ?? 0) > page * 15 && (
                <Link href={url + (page + 1)}>Selanjutnya</Link>
              )}
            </div>
          </aside>
        )}
        <section
          key={slug + (m?.revision ?? "")}
          className="card-base min-w-0 space-y-4 p-5"
        >
          {!shop ? (
            <p>Toko tidak ditemukan.</p>
          ) : profile.error ||
            locations.error ||
            settings.error ||
            owner?.error ? (
            <Alert tone="danger">Gagal membaca pengaturan pembayaran.</Alert>
          ) : (
            <>
              <h2 className="break-words text-xl font-semibold">{shop.name}</h2>
              <ReceiverSettings platform={platform} tenant={shop.id} slug={shop.slug} />
              {platform && !m ? (
                <>
                  {!owner?.data && (
                    <details>
                      <summary className="cursor-pointer font-semibold text-accent">
                        Gunakan akun utama OMZETARA
                      </summary>
                      {controls("Toko milik merchant utama", "main")}
                    </details>
                  )}
                  <details open={!!owner?.data}>
                    <summary className="cursor-pointer font-semibold text-accent">
                      Hubungkan proyek merchant toko
                    </summary>
                    {controls("Settlement langsung ke toko", "direct")}
                  </details>
                </>
              ) : !m ? (
                <p>
                  Menunggu Admin OMZETARA menghubungkan merchant dan memberikan
                  izin.
                </p>
              ) : (
                <>
                  {platform && (
                    <>
                      <p className="text-sm text-muted">
                        {m.use_main ? "Akun utama" : "Proyek merchant toko"} ·
                        Mencabut izin juga mematikan metode terkait di web dan
                        seluruh cabang. Aktivasi ulang memerlukan persetujuan
                        toko.
                      </p>
                      {controls(
                        "Izin pembayaran",
                        "grant",
                        m.allow_qris,
                        m.allow_va,
                      )}
                    </>
                  )}
                  {platform ? (
                    <h3 className="font-semibold">Aktivasi oleh toko</h3>
                  ) : !ctx?.access.canWrite ? (
                    <Alert tone="warning">
                      Lisensi tidak mengizinkan aktivasi baru.
                    </Alert>
                  ) : null}
                  {[
                    { name: "Pemesanan online", id: "", is_active: true },
                    ...locations.data,
                  ].map((b) => {
                    const f = settings.data.find((r) => r.branch_id === b.id);
                    const qr = b.id ? !!f?.qris : m.web_qris,
                      va = b.id ? !!f?.va : m.web_va;
                    return (
                      <div key={b.id}>
                        {platform || !b.is_active ? (
                          <div className="flex flex-wrap justify-between gap-2 border-t py-3 text-sm">
                            <strong>{b.name}</strong>
                            <span>
                              {b.is_active
                                ? [
                                    "QRIS " + (qr ? "aktif" : "mati"),
                                    "VA " + (va ? "aktif" : "mati"),
                                  ].join(" · ")
                                : "Cabang nonaktif"}
                            </span>
                          </div>
                        ) : (
                          controls(b.name, "store", qr, va, b.id || undefined)
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
