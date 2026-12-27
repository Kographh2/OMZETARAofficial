import { ProductIdentity } from "@/components/search-json";
import { pageMetadata } from "@/lib/public-search";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  Check,
  ClipboardList,
  Clock3,
  Package,
  Palette,
  QrCode,
  ScanLine,
  ShoppingBag,
  Smartphone,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/feedback";
import { formatIDR } from "@/lib/utils";
import {
  buildWhatsAppHref,
  getMarketingSettings,
  getPublicPlans,
  planLeadMessage,
  planPriceLabel,
  planQuotaSummary,
} from "@/lib/public-data";

export const metadata = pageMetadata("/");

const features = [
  {
    icon: ShoppingBag,
    title: "Kasir yang mengikuti alur toko",
    body: "Cari produk, pilih opsi, terapkan diskon sesuai izin, lalu cetak struk. Alur pendek untuk jam sibuk.",
  },
  {
    icon: QrCode,
    title: "Pesanan mandiri lewat QR",
    body: "Setiap toko punya tautan menu sendiri. Pelanggan memesan dari ponsel tanpa perlu memasang aplikasi.",
  },
  {
    icon: Package,
    title: "Menu dan stok terpusat",
    body: "Kategori, harga, ketersediaan, dan stok dicatat di satu tempat. Perubahan langsung terasa di kasir.",
  },
  {
    icon: Users,
    title: "Peran staf yang jelas",
    body: "Admin toko mengatur menu dan laporan; kasir mengurus transaksi sesuai kewenangannya.",
  },
  {
    icon: BarChart3,
    title: "Laporan penjualan dan kas",
    body: "Lihat penjualan, diskon, pengeluaran, dan metode pembayaran. Ekspor untuk pembukuan.",
  },
  {
    icon: ScanLine,
    title: "Pemindai QR pendamping",
    body: "Gunakan kamera ponsel atau pemindai USB/Bluetooth. Tautan pairing singkat dan bisa dicabut.",
  },
];

export default async function HomePage() {
  const [plans, settings] = await Promise.all([getPublicPlans(), getMarketingSettings()]);
  const whatsapp = buildWhatsAppHref(
    settings?.sales_whatsapp,
    "Halo OMZETARA, saya ingin bertanya tentang aplikasi kasir dan pemesanan mandiri. Referensi: WEB-HOME.",
  );
  const trialDays = settings?.trial_days ?? 90;
  const bonusEnabled = settings?.bonus_enabled ?? true;
  const bonusDays = settings?.bonus_days ?? 60;
  const featuredPlans = plans.filter((plan) => plan.is_public).slice(0, 3);

  return (
    <>
      <ProductIdentity/>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-content gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:py-24">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="accent">Untuk UMKM Indonesia</Badge>
              <span className="text-xs text-muted">Kasir · Pesanan mandiri · Laporan</span>
            </div>
            <h1 className="mt-5 max-w-xl text-balance text-4xl font-semibold leading-[1.1] tracking-tight text-ink sm:text-5xl">
              OMZETARA, aplikasi kasir untuk toko dan usaha kuliner.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-7 text-muted">
              Dari warung sampai kafe dengan beberapa cabang, catat transaksi tunai dan QRIS,
              terima pesanan dari menu QR, lalu cek stok dan laba harian di satu aplikasi POS.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ButtonLink href="/daftar" variant="primary" size="lg">
                Mulai uji coba {Math.round(trialDays / 30)} bulan
                <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
              {whatsapp ? (
                <ButtonLink href={whatsapp} external variant="secondary" size="lg">
                  Tanya lewat WhatsApp
                </ButtonLink>
              ) : (
                <ButtonLink href="/contact" variant="secondary" size="lg">
                  Hubungi kami
                </ButtonLink>
              )}
            </div>
            <ul className="mt-7 grid max-w-lg gap-2 text-sm text-ink/80 sm:grid-cols-2">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                Uji coba tanpa kartu kredit
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                Pesanan mandiri tanpa aplikasi
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                Laporan siap diekspor
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                Data toko terpisah per akun
              </li>
            </ul>
          </div>

          <div className="relative">
            <div className="absolute -inset-x-2 -bottom-3 h-full rounded-md border border-line bg-paper-sunken/60" aria-hidden />
            <div className="relative overflow-hidden rounded-md border border-line bg-white shadow-lift">
              <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded bg-ink text-[10px] font-bold text-white">K</span>
                  <div>
                    <p className="text-xs font-semibold leading-4 text-ink">Kopi Senja</p>
                    <p className="text-2xs leading-3 text-muted">Cabang Pasar Baru · Kasir 1</p>
                  </div>
                </div>
                <Badge tone="positive">Buka</Badge>
              </div>
              <div className="grid sm:grid-cols-[1.4fr_1fr]">
                <div className="border-b border-line p-3.5 sm:border-b-0 sm:border-r">
                  <div className="flex items-center gap-2 rounded border border-line bg-paper px-2.5 py-1.5 text-xs text-muted">
                    <ScanLine className="h-3.5 w-3.5" aria-hidden />
                    Cari produk atau pindai SKU
                  </div>
                  <div className="mt-3 flex gap-1.5 overflow-hidden">
                    {["Semua", "Kopi", "Makanan", "Minuman"].map((item, index) => (
                      <span
                        key={item}
                        className={
                          index === 0
                            ? "rounded bg-ink px-2 py-1 text-2xs font-medium text-white"
                            : "rounded border border-line px-2 py-1 text-2xs text-muted"
                        }
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      { name: "Es Kopi Susu", price: 18000, note: "Kopi" },
                      { name: "Americano", price: 15000, note: "Kopi" },
                      { name: "Croissant", price: 22000, note: "Makanan" },
                      { name: "Teh Melati", price: 10000, note: "Minuman" },
                    ].map((product) => (
                      <div key={product.name} className="rounded border border-line p-2.5">
                        <div className="mb-2 h-10 rounded-sm bg-paper-sunken" aria-hidden />
                        <p className="text-[11px] font-medium leading-4 text-ink">{product.name}</p>
                        <div className="mt-0.5 flex items-center justify-between">
                          <span className="text-2xs text-muted">{product.note}</span>
                          <span className="text-2xs font-semibold text-ink">{formatIDR(product.price)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col p-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-ink">Pesanan #A-024</p>
                    <span className="text-2xs text-muted">Dine-in</span>
                  </div>
                  <div className="mt-3 space-y-2.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-ink">2× Es Kopi Susu</span>
                      <span className="shrink-0 font-medium text-ink">{formatIDR(36000)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-ink">1× Croissant</span>
                      <span className="shrink-0 font-medium text-ink">{formatIDR(22000)}</span>
                    </div>
                    <div className="text-2xs text-muted">Catatan: kopi tanpa gula</div>
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-dashed border-line pt-2.5 text-[11px]">
                    <div className="flex justify-between text-muted">
                      <span>Subtotal</span><span>{formatIDR(58000)}</span>
                    </div>
                    <div className="flex justify-between text-muted">
                      <span>Pajak 0%</span><span>{formatIDR(0)}</span>
                    </div>
                    <div className="flex justify-between pt-1 text-xs font-semibold text-ink">
                      <span>Total</span><span>{formatIDR(58000)}</span>
                    </div>
                  </div>
                  <div className="mt-auto pt-4">
                    <div className="flex h-8 items-center justify-center rounded bg-ink text-xs font-medium text-white">
                      Bayar tunai
                    </div>
                    <p className="mt-2 text-center text-2xs leading-4 text-muted">
                      Ilustrasi antarmuka. Bukan data penjualan nyata.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-content px-4 py-12 sm:px-6">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Clock3,
                title: "Saat antrean di kasir panjang",
                body: "Cari barang lewat nama atau SKU. Jika pelanggan masih memilih, parkir keranjangnya dan layani pembeli berikutnya.",
              },
              {
                icon: Smartphone,
                title: "Saat pelanggan memesan dari meja",
                body: "Pelanggan memindai QR menu dan memesan lewat ponsel tanpa memasang aplikasi. Tim dapur bisa membaca catatan pada pesanan yang sudah lunas.",
              },
              {
                icon: Banknote,
                title: "Saat menghitung laba hari ini",
                body: "Masukkan harga bahan dan takaran resep. OMZETARA menghitung biaya per porsi dan menguranginya dari penjualan bersama pajak, biaya platform, dan pengeluaran tercatat.",
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-paper text-ink">
                  <item.icon className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-ink">{item.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-2xl">
          <p className="eyebrow">Satu alur kerja</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Dari menu sampai uang masuk, tercatat.
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted">
            Tidak semua toko butuh sistem yang sama. Karena itu OMZETARA disusun modular:
            mulai dari kasir, tambahkan pemesanan mandiri, lalu lengkapi laporan dan tim
            sesuai kebutuhan.
          </p>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="card-base p-4">
              <feature.icon className="h-5 w-5 text-accent" aria-hidden />
              <h3 className="mt-3 text-sm font-semibold text-ink">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted">{feature.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <Link href="/features" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
            Lihat semua fitur <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-content gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow">Pesanan mandiri</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Satu tautan untuk menu toko Anda.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-7 text-muted">
              Tempel QR di meja atau kemasan. Pelanggan membuka menu, memilih produk dan
              opsi, lalu mengirim pesanan. Pesanan masuk ke antrean toko dengan nomor yang
              jelas.
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-ink/85">
              {[
                "Logo, nama, warna, dan font mengikuti identitas toko.",
                "Atur jam buka, minimum order, dan jenis pesanan yang diterima.",
                "Pesanan online bisa ditutup kapan saja tanpa menghapus menu.",
                "Pembayaran online hanya aktif setelah integrasi penyedia disetujui.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-positive" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2">
              <Badge tone="neutral">Dine-in</Badge>
              <Badge tone="neutral">Takeaway</Badge>
              <Badge tone="neutral">Pickup</Badge>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[320px]">
            <div className="rounded-[26px] border border-line bg-ink p-2 shadow-lift">
              <div className="overflow-hidden rounded-[20px] bg-paper">
                <div className="bg-white px-4 pb-3 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">KS</span>
                    <div>
                      <p className="text-xs font-semibold text-ink">Kopi Senja</p>
                      <p className="text-2xs text-muted">Buka · 08.00–22.00</p>
                    </div>
                  </div>
                  <div className="mt-3 rounded border border-line bg-paper px-2.5 py-2 text-2xs text-muted">
                    Cari menu…
                  </div>
                </div>
                <div className="flex gap-1.5 px-3 py-2.5">
                  <span className="rounded bg-ink px-2 py-1 text-2xs text-white">Semua</span>
                  <span className="rounded border border-line px-2 py-1 text-2xs text-muted">Kopi</span>
                  <span className="rounded border border-line px-2 py-1 text-2xs text-muted">Roti</span>
                </div>
                <div className="space-y-2 px-3 pb-4">
                  {["Es Kopi Susu", "Americano", "Croissant"].map((item, index) => (
                    <div key={item} className="flex items-center gap-2 rounded border border-line bg-white p-2">
                      <div className="h-9 w-9 rounded bg-paper-sunken" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-ink">{item}</p>
                        <p className="text-2xs text-muted">{formatIDR([18000, 15000, 22000][index])}</p>
                      </div>
                      <span className="flex h-6 w-6 items-center justify-center rounded border border-line text-xs text-ink">+</span>
                    </div>
                  ))}
                  <div className="mt-2 rounded bg-ink px-3 py-2 text-center text-2xs font-medium text-white">
                    Lihat pesanan · 3 item
                  </div>
                  <p className="pt-1 text-center text-[10px] leading-4 text-muted">
                    Ilustrasi halaman pesanan pelanggan.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Paket</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Pilih sesuai ukuran usaha.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-7 text-muted">
              Harga di bawah adalah data paket yang dapat diubah oleh pengelola platform.
              Pembelian lisensi dibantu lewat WhatsApp, bukan checkout otomatis.
            </p>
          </div>
          <Link href="/pricing" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
            Detail paket <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {featuredPlans.length > 0 ? (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {featuredPlans.map((plan) => {
              const waived = planLeadMessage(plan.code, plan.name);
              const href = buildWhatsAppHref(settings?.sales_whatsapp, waived) || "/contact";
              return (
                <div key={plan.id} className="card-base flex flex-col p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-ink">{plan.name}</h3>
                    {plan.code === "growth" ? <Badge tone="accent">Populer</Badge> : null}
                  </div>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-ink">
                    {planPriceLabel(plan)}
                    {plan.price_idr > 0 ? <span className="text-sm font-normal text-muted"> /bulan</span> : null}
                  </p>
                  <p className="mt-2 min-h-10 text-sm leading-6 text-muted">{plan.description}</p>
                  <ul className="mt-4 space-y-2 text-[13px] text-ink/80">
                    {planQuotaSummary(plan).map((quota) => (
                      <li key={quota} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                        {quota}
                      </li>
                    ))}
                    <li className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden />
                      Pesanan mandiri & laporan
                    </li>
                  </ul>
                  <div className="mt-5">
                    <ButtonLink href={href} external={Boolean(settings?.sales_whatsapp)} variant="secondary" size="sm" className="w-full">
                      {plan.code === "enterprise" ? "Minta penawaran" : "Tanya paket ini"}
                    </ButtonLink>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 rounded-md border border-dashed border-line bg-white px-6 py-10 text-center">
            <ClipboardList className="mx-auto h-6 w-6 text-muted" aria-hidden />
            <p className="mt-3 text-sm font-medium text-ink">Daftar paket belum tersedia di pratinjau ini.</p>
            <p className="mt-1 text-sm text-muted">
              Hubungi kami untuk informasi paket dan harga terbaru.
            </p>
            <div className="mt-4 flex justify-center">
              <ButtonLink href="/contact" variant="secondary" size="sm">Hubungi OMZETARA</ButtonLink>
            </div>
          </div>
        )}

        <div className="mt-5 rounded border border-line bg-white px-4 py-3 text-[13px] leading-6 text-muted">
          Uji coba {Math.round(trialDays / 30)} bulan untuk pendaftaran baru yang memenuhi syarat.
          {bonusEnabled
            ? ` Pembelian paket yang memenuhi syarat mendapat bonus ${Math.round(bonusDays / 30)} bulan setelah masa berbayar. Syarat dan perhitungan ditampilkan saat aktivasi.`
            : " Promosi bonus sedang tidak aktif."}{" "}
          <Link href="/subscription-policy" className="font-medium text-accent hover:underline">
            Baca kebijakan lisensi.
          </Link>
        </div>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-content gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-accent" aria-hidden />
              <p className="eyebrow">Identitas toko tetap milik Anda</p>
            </div>
            <h2 className="mt-2 max-w-xl text-2xl font-semibold tracking-tight text-ink">
              Menu yang terasa seperti toko Anda, bukan template asing.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted">
              Unggah logo dan banner, atur warna, lalu pilih font. Halaman pesanan
              pelanggan memakai identitas toko Anda dengan struktur yang tetap mudah
              digunakan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">Logo & banner</Badge>
            <Badge tone="neutral">Warna tema</Badge>
            <Badge tone="neutral">Font pilihan</Badge>
            <Badge tone="neutral">Reset ke default</Badge>
            <Badge tone="neutral">Struk toko</Badge>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-content px-4 py-16 sm:px-6">
        <div className="rounded-md border border-ink bg-ink px-6 py-10 text-white sm:px-10">
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-white/60">Mulai dari hal kecil</p>
              <h2 className="mt-2 max-w-xl text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
                Rapikan jualan hari ini, bukan menunggu sistem sempurna.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-7 text-white/70">
                Buat akun, susun menu, dan coba alur kasir. Jika butuh bantuan, tim kami
                dapat dihubungi lewat WhatsApp.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <ButtonLink href="/daftar" variant="accent" size="lg">
                Coba gratis
              </ButtonLink>
              <ButtonLink href="/contact" variant="secondary" size="lg" className="border-white/30 bg-transparent text-white hover:bg-white/10">
                Hubungi kami
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
