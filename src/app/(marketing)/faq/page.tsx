import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

export const metadata: Metadata = {
  title: "Pertanyaan Umum",
  description:
    "Jawaban tentang uji coba, lisensi, pembayaran, pemesanan mandiri, pemindai, data, dan ekspor di OMZETARA.",
};

const faqs = [
  {
    question: "Apakah OMZETARA bisa dipakai lebih dari satu toko?",
    answer:
      "Setiap akun toko memiliki ruang data sendiri. Angka pada paket menentukan berapa outlet, akun kasir, dan produk yang dapat dibuat. Data antar-tenant dipisahkan dengan RLS di database dan pemeriksaan peran di server.",
  },
  {
    question: "Bagaimana cara membeli lisensi?",
    answer:
      "Pembelian dilakukan manual melalui WhatsApp. Pengelola platform memverifikasi pembayaran di luar aplikasi, lalu mengaktifkan atau memperpanjang lisensi. Tidak ada checkout otomatis untuk lisensi OMZETARA.",
  },
  {
    question: "Apakah ada uji coba dan bonus?",
    answer:
      "Pendaftaran baru yang memenuhi syarat dapat memperoleh uji coba. Pembelian paket yang memenuhi syarat dapat mendapat bonus setelah periode berbayar. Durasi dan syarat berasal dari pengaturan platform serta promosi aktif, dan perhitungannya ditampilkan saat aktivasi.",
  },
  {
    question: "Apakah pelanggan perlu memasang aplikasi untuk memesan?",
    answer:
      "Tidak. Pelanggan membuka tautan /order/{slug} dari QR atau tautan toko melalui browser ponsel. Tampilan menu dibuat mobile-first.",
  },
  {
    question: "Apakah QR pesanan bisa dipakai untuk pembayaran?",
    answer:
      "Tidak. QR pada OMZETARA adalah tautan ke menu toko. Pemindaian kode pembayaran tidak pernah dianggap sebagai pembayaran berhasil. Status lunas hanya berasal dari respons penyedia yang terverifikasi atau pencatatan tunai yang sah.",
  },
  {
    question: "Kapan pembayaran QRIS tersedia?",
    answer:
      "Pembayaran digital hanya diaktifkan setelah merchant disetujui penyedia dan integrasi produksi tersedia. Mode sandbox dapat dipakai untuk pengujian dan selalu diberi label sandbox. QRIS CPM yang memindai QR pelanggan memerlukan kontrak CPM Acquirer tersendiri dan tetap nonaktif sampai disetujui.",
  },
  {
    question: "Apa yang terjadi jika masa aktif habis?",
    answer:
      "Data tidak dihapus otomatis. Setelah masa aktif berakhir, toko dapat masuk masa tenggang lalu mode hanya-baca. Pengelolaan ekspor data dan bantuan tetap tersedia sesuai kebijakan.",
  },
  {
    question: "Bisakah memakai pemindai USB atau Bluetooth biasa?",
    answer:
      "Pemindai HID keyboard wedge adalah baseline yang paling kompatibel: perangkat mengetik kode ke kolom input yang difokuskan. WebHID/WebUSB bersifat opsional dan bergantung browser. Tidak semua pemindai Bluetooth dapat dikenali langsung oleh situs.",
  },
  {
    question: "Apakah layar ponsel bisa selalu menyala saat memindai?",
    answer:
      "Tidak ada jaminan. Screen Wake Lock hanya bekerja jika didukung dan diizinkan. Penghemat daya, baterai rendah, atau kebijakan sistem dapat mematikan layar. Aplikasi menyediakan preferensi dan panduan, bukan janji teknis yang tidak mungkin dipenuhi.",
  },
  {
    question: "Apakah data bisa diekspor?",
    answer:
      "Laporan penjualan dan keuangan dapat diekspor ke PDF dan XLSX dengan filter tanggal. Ekspor dibatasi untuk peran yang berwenang dan tidak memakai tautan publik permanen.",
  },
  {
    question: "Apakah font dan logo milik saya bisa dipakai?",
    answer:
      "Bisa. Logo dan banner divalidasi tipe dan ukurannya. Font dapat dipilih dari daftar terkurasi atau diunggah sebagai TTF/OTF. Pengguna bertanggung jawab memastikan lisensi font. SVG tidak diizinkan untuk menghindari risiko injeksi.",
  },
  {
    question: "Apakah OMZETARA sudah tersertifikasi?",
    answer:
      "Tidak ada klaim sertifikasi yang dibuat di halaman ini. Dokumen legal pada situs adalah template yang memerlukan tinjauan hukum. Status kepatuhan aktual harus diverifikasi sebelum dipromosikan.",
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-content px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <p className="eyebrow">FAQ</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Pertanyaan yang sering diajukan.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Jika jawaban belum ada, hubungi kami. Kami berusaha menjelaskan batasan teknis
          dan komersial secara apa adanya.
        </p>
      </div>

      <div className="mt-8 max-w-3xl divide-y divide-line rounded-md border border-line bg-white">
        {faqs.map((faq) => (
          <details key={faq.question} className="group px-4 py-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
              {faq.question}
              <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="mt-2 pr-8 text-sm leading-6 text-muted">{faq.answer}</p>
          </details>
        ))}
      </div>

      <div className="mt-8 rounded border border-line bg-paper px-4 py-4 text-sm leading-6 text-muted">
        Masih ada pertanyaan?{" "}
        <Link href="/contact" className="font-medium text-accent hover:underline">
          Hubungi OMZETARA
        </Link>{" "}
        atau baca{" "}
        <Link href="/terms" className="font-medium text-accent hover:underline">
          ketentuan layanan
        </Link>
        .
      </div>
    </div>
  );
}
