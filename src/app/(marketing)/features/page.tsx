import type { Metadata } from "next";
import {
  BarChart3,
  Boxes,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  LayoutGrid,
  MonitorSmartphone,
  Palette,
  QrCode,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Fitur",
  description:
    "Fitur OMZETARA: kasir, pesanan mandiri, katalog, stok, staf, laporan, kustomisasi, dan pemindai QR pendamping.",
};

const groups = [
  {
    icon: LayoutGrid,
    title: "Kasir untuk jam sibuk",
    body: "Pencarian cepat, filter kategori, opsi produk, catatan, diskon sesuai izin, pajak dan biaya layanan, struk, serta riwayat pesanan.",
    points: [
      "Input SKU atau scan HID keyboard wedge",
      "Pesanan dine-in, takeaway, dan pickup",
      "Pembayaran tunai, transfer manual, atau sandbox terkontrol",
    ],
  },
  {
    icon: QrCode,
    title: "Pesanan mandiri",
    body: "Menu publik mobile-first pada /order/{slug}. Pelanggan memilih produk, opsi, jumlah, dan mengirim pesanan tanpa akun.",
    points: [
      "QR meja/kemasan berisi tautan menu, bukan QR pembayaran",
      "Nama, kontak, dan catatan pelanggan dapat diatur kewajibannya",
      "Status pesanan dapat dilihat lewat tautan aman",
    ],
  },
  {
    icon: Boxes,
    title: "Katalog dan stok",
    body: "Kelola kategori, produk, harga, biaya, SKU, gambar, ketersediaan, dan stok. Produk habis tetap tampil sebagai tidak tersedia.",
    points: [
      "Opsi produk dengan tambahan harga",
      "Peringatan stok rendah",
      "Urutan tampilan menu toko",
    ],
  },
  {
    icon: Users,
    title: "Staf dan cabang",
    body: "Pisahkan peran admin toko dan kasir. Undang staf lewat surel, tetapkan cabang, nonaktifkan akses, dan tinjau tindakan sensitif.",
    points: [
      "Kuota kasir dan cabang mengikuti paket",
      "Kasir tidak dapat mengubah pengaturan toko",
      "Log audit untuk perubahan peran dan tindakan administratif",
    ],
  },
  {
    icon: BarChart3,
    title: "Laporan dan keuangan",
    body: "Pendapatan dari pesanan lunas, pengeluaran, koreksi, dan rekap metode pembayaran. Laporan dapat diekspor PDF dan XLSX dengan filter tanggal.",
    points: [
      "Ledger terpisah dari pendapatan lisensi platform",
      "Koreksi menggunakan reversal, bukan edit diam-diam",
      "Zona waktu Asia/Jakarta dan format Rupiah",
    ],
  },
  {
    icon: ScanLine,
    title: "Pemindai pendamping",
    body: "Pairing ponsel lewat token sekali pakai. Kamera memakai getUserMedia dengan dukungan pemilih kamera, torch jika tersedia, suara, getaran, dan status koneksi.",
    points: [
      "Baseline pemindai HID USB/Bluetooth",
      "PWA manifest dan panduan Add to Home Screen",
      "Wake Lock hanya best-effort, dengan penjelasan batasan",
    ],
  },
  {
    icon: Palette,
    title: "Kustomisasi toko",
    body: "Logo, banner, warna, dan font. Gunakan font bawaan, pilihan Google Fonts terkurasi, atau unggah TTF/OTF dengan konfirmasi lisensi.",
    points: [
      "Path penyimpanan terpisah per tenant",
      "Validasi tipe, ukuran, dan signature berkas",
      "Tanpa injeksi HTML/JS/CSS bebas",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Isolasi data tenant",
    body: "RLS pada tabel milik tenant, pemeriksaan peran di server, dan operasi finansial melalui fungsi database dengan service role.",
    points: [
      "Tidak ada kepercayaan pada tenant_id dari klien",
      "Ekspor dan tindakan sensitif dibatasi peran",
      "Kunci layanan tidak pernah dikirim ke browser",
    ],
  },
];

const operational = [
  { icon: MonitorSmartphone, label: "Desktop/tablet untuk kasir dan admin" },
  { icon: ClipboardCheck, label: "Alur status pesanan yang jelas" },
  { icon: FileSpreadsheet, label: "Ekspor laporan untuk pembukuan" },
  { icon: CreditCard, label: "Adapter pembayaran dengan pengaman produksi" },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-content px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <p className="eyebrow">Fitur</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Yang benar-benar dipakai setiap hari.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Fokus pada alur toko: menyusun menu, melayani pesanan, memantau stok, dan membaca
          angka. Fitur tambahan tetap opsional agar tidak mengganggu pekerjaan utama.
        </p>
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {groups.map((group) => (
          <section key={group.title} className="card-base p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-paper text-ink">
                <group.icon className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
                <p className="mt-1.5 text-sm leading-6 text-muted">{group.body}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-[13px] text-ink/80">
              {group.points.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-10 rounded-md border border-line bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Dasar operasional</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {operational.map((item) => (
            <div key={item.label} className="flex items-start gap-2 rounded border border-line p-3">
              <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="text-[13px] leading-5 text-ink/80">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <Alert tone="warning" title="Pembayaran digital memerlukan persetujuan">
          DANA Gapura checkout dan QRIS CPM adalah jalur integrasi yang berbeda. CPM tidak
          diaktifkan hanya karena penyedia mendukung QRIS. Fitur CPM tetap tertutup sampai
          ada kontrak acquirer, spesifikasi, kredensial, dan persetujuan produksi. Mode
          sandbox diberi label jelas dan tidak memproses uang nyata.
        </Alert>
        <Alert tone="neutral" title="Batasan yang perlu diketahui">
          Kamera membutuhkan HTTPS. Wake Lock tidak menjamin layar tetap menyala. Tidak
          semua pemindai Bluetooth dapat dibaca langsung oleh browser. Fitur yang bergantung
          pada penyedia atau perangkat akan menampilkan status yang sebenarnya, bukan
          perangkat palsu.
        </Alert>
      </section>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-md border border-ink bg-ink px-6 py-7 text-white">
        <div>
          <h2 className="text-xl font-semibold">Lihat apakah cocok untuk toko Anda.</h2>
          <p className="mt-1 text-sm text-white/70">
            Mulai dari uji coba, atau tanyakan paket yang sesuai.
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/daftar" variant="accent">Coba gratis</ButtonLink>
          <ButtonLink href="/pricing" variant="secondary" className="border-white/30 bg-transparent text-white hover:bg-white/10">
            Lihat harga
          </ButtonLink>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Badge tone="neutral">Bahasa Indonesia</Badge>
        <Badge tone="neutral">Rupiah</Badge>
        <Badge tone="neutral">Asia/Jakarta</Badge>
        <Badge tone="neutral">Mobile-first untuk pelanggan</Badge>
      </div>
    </div>
  );
}
