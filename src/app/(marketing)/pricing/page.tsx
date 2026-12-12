import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, MessageCircle } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import {
  buildWhatsAppHref,
  getMarketingSettings,
  getPublicPlans,
  planLeadMessage,
  planPriceLabel,
  planQuotaSummary,
} from "@/lib/public-data";
import { formatIDR } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Harga dan Paket",
  description:
    "Bandingkan paket OMZETARA untuk kasir, pesanan mandiri, staf, cabang, dan laporan. Pembelian lisensi dibantu lewat WhatsApp.",
};

function quota(value: number | null, suffix: string, unlimitedLabel = "Tidak dibatasi") {
  if (value === null) return unlimitedLabel;
  return `${value.toLocaleString("id-ID")} ${suffix}`;
}

export default async function PricingPage() {
  const [plans, settings] = await Promise.all([getPublicPlans(), getMarketingSettings()]);
  const trialDays = settings?.trial_days ?? 90;
  const bonusDays = settings?.bonus_days ?? 60;
  const bonusEnabled = settings?.bonus_enabled ?? true;

  return (
    <div className="mx-auto max-w-content px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <p className="eyebrow">Harga</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Paket yang jelas, sesuai kebutuhan toko.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Harga di halaman ini dibaca dari konfigurasi paket pengelola platform. Pembelian
          lisensi dilakukan manual melalui WhatsApp; tidak ada penagihan otomatis di dalam
          aplikasi. Pengelola memverifikasi pembayaran lalu mengaktifkan lisensi.
        </p>
      </div>

      <div className="mt-6 rounded border border-line bg-white px-4 py-3 text-[13px] leading-6 text-ink/80">
        Uji coba <strong>{Math.round(trialDays / 30)} bulan</strong> untuk pendaftaran baru
        yang memenuhi syarat.
        {bonusEnabled ? (
          <>
            {" "}Pembelian paket yang memenuhi syarat mendapat bonus{" "}
            <strong>{Math.round(bonusDays / 30)} bulan</strong> setelah periode berbayar.
            Perhitungan tanggal berakhir ditampilkan saat aktivasi.
          </>
        ) : (
          " Promosi bonus sedang tidak aktif."
        )}{" "}
        <Link href="/subscription-policy" className="font-medium text-accent hover:underline">
          Ketentuan lengkap
        </Link>
        .
      </div>

      {plans.length === 0 ? (
        <Alert tone="info" className="mt-8" title="Daftar paket belum dapat dimuat">
          Pratinjau ini belum terhubung ke data paket. Hubungi OMZETARA untuk mendapatkan
          penawaran terbaru. Jangan menganggap daftar harga pada kode sebagai harga final.
        </Alert>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const href =
              buildWhatsAppHref(
                settings?.sales_whatsapp,
                planLeadMessage(plan.code, plan.name),
              ) || "/contact";
            const popular = plan.code === "growth";
            return (
              <div
                key={plan.id}
                className={`card-base flex flex-col p-5 ${popular ? "border-ink" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">{plan.name}</h2>
                  {popular ? <Badge tone="ink">Paling sesuai</Badge> : null}
                </div>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-ink">
                  {planPriceLabel(plan)}
                  {plan.price_idr > 0 ? (
                    <span className="text-sm font-normal text-muted"> /bulan</span>
                  ) : null}
                </p>
                <p className="mt-2 min-h-10 text-[13px] leading-6 text-muted">
                  {plan.description || "Paket OMZETARA."}
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-[13px] text-ink/85">
                  {planQuotaSummary(plan).map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                      {item}
                    </li>
                  ))}
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                    Kasir & pesanan mandiri
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                    Laporan & ekspor
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                    Pemindai QR pendamping
                  </li>
                </ul>
                <div className="mt-5">
                  <ButtonLink
                    href={href}
                    external={Boolean(settings?.sales_whatsapp)}
                    variant={popular ? "primary" : "secondary"}
                    className="w-full"
                    size="sm"
                  >
                    {settings?.sales_whatsapp ? (
                      <>
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        Tanya paket
                      </>
                    ) : (
                      "Hubungi kami"
                    )}
                  </ButtonLink>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {plans.length > 0 ? (
        <div className="mt-10 overflow-x-auto">
          <table className="table-base">
            <caption className="sr-only">Perbandingan kuota paket OMZETARA</caption>
            <thead>
              <tr>
                <th scope="col">Paket</th>
                <th scope="col">Harga</th>
                <th scope="col">Outlet</th>
                <th scope="col">Kasir</th>
                <th scope="col">Produk</th>
                <th scope="col">Fitur utama</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td className="font-medium">{plan.name}</td>
                  <td className="tabular-nums">
                    {plan.code === "enterprise" ? "Penawaran" : `${formatIDR(plan.price_idr)}/bln`}
                  </td>
                  <td>{quota(plan.max_branches, "outlet")}</td>
                  <td>{quota(plan.max_cashiers, "akun")}</td>
                  <td>{quota(plan.max_products, "produk")}</td>
                  <td className="text-muted">
                    {plan.code === "enterprise"
                      ? "Kuota khusus, onboarding dibantu"
                      : "Kasir, self-order, laporan, scanner"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        <div className="card-base p-5">
          <h2 className="text-sm font-semibold text-ink">Bagaimana pembelian bekerja?</h2>
          <ol className="mt-3 space-y-2 text-sm leading-6 text-muted">
            <li>1. Pilih paket dan hubungi kami lewat WhatsApp.</li>
            <li>2. Verifikasi pembayaran dilakukan di luar aplikasi.</li>
            <li>3. Pengelola mengaktifkan lisensi dan tanggal berakhir tampil di dashboard.</li>
          </ol>
        </div>
        <div className="card-base p-5">
          <h2 className="text-sm font-semibold text-ink">Jika masa aktif berakhir</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Data tidak otomatis dihapus. Akses dapat menjadi masa tenggang, lalu hanya-baca.
            Toko tetap dapat meminta ekspor data dan bantuan.
          </p>
          <Link href="/refund-policy" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
            Kebijakan refund <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <div className="card-base p-5">
          <h2 className="text-sm font-semibold text-ink">Pembayaran pelanggan</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Integrasi pembayaran digital untuk pelanggan toko hanya diaktifkan setelah
            merchant disetujui penyedia. Sebelum itu, gunakan tunai atau transfer manual.
            Pemindaian QR bukan bukti pembayaran.
          </p>
        </div>
      </div>

      {!settings?.sales_whatsapp ? (
        <div className="mt-8">
          <Alert tone="warning" title="Nomor WhatsApp penjualan belum diatur">
            Pengelola platform perlu mengisi nomor WhatsApp penjualan pada pengaturan
            platform. Sementara itu, gunakan halaman kontak.
          </Alert>
        </div>
      ) : null}
    </div>
  );
}
