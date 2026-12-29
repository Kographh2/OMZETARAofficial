import {MarketingTrail} from "@/components/marketing-trail";
import { pageMetadata } from "@/lib/public-search";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Alert,Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import {

  getMarketingSettings,
  getPublicPlans,

  planPriceLabel,
  planQuotaSummary,
} from "@/lib/public-data";
import { formatIDR } from "@/lib/utils";

export const metadata = pageMetadata("/pricing");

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
        <MarketingTrail label="Harga dan paket" />
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Paket yang jelas, sesuai kebutuhan toko.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Pesan lisensi langsung dari akun pemilik toko. Bayar dengan QRIS, Virtual Account, Alfamart atau Indomaret.
        </p>
      </div>

      <div className="mt-6 rounded border border-line bg-white px-4 py-3 text-[13px] leading-6 text-ink/80">
        {trialDays>0&&`Uji coba Growth ${Math.round(trialDays/30)} bulan untuk pendaftaran baru yang memenuhi syarat.`}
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

      {!plans.some(p=>p.price_idr>0) ? (
        <Alert tone="info" className="mt-8" title="Daftar paket belum dapat dimuat">
          Paket belum tersedia. Silakan periksa kembali beberapa saat lagi.
        </Alert>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.filter(p=>p.price_idr>0).map((plan) => {
            const href="/lisensi?plan="+plan.code;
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

                    variant={popular ? "primary" : "secondary"}
                    className="w-full"
                    size="sm"
                  >
                    Pesan paket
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
                    {plan.price_idr===0 ? "Belum tersedia" : `${formatIDR(plan.price_idr)}/bln`}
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
            <li>1. Pilih paket dan masuk sebagai pemilik.</li><li>2. Periksa promo dan total tagihan.</li><li>3. Selesaikan pembayaran untuk mengaktifkan lisensi.</li>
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


    </div>
  );
}
