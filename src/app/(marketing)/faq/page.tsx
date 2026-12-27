import { SearchJson } from "@/components/search-json";
import { pageMetadata } from "@/lib/public-search";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

export const metadata = pageMetadata("/faq");

const faqs = [
  {
    question: "Apa itu OMZETARA dan siapa yang bisa menggunakannya?",
    answer:
      "OMZETARA adalah aplikasi kasir untuk UMKM Indonesia, termasuk toko, warung, dan kafe. Kasir mencatat pesanan dan pembayaran, sedangkan pemilik toko mengelola produk, staf, cabang, dan laporan melalui web.",
  },
  {
    question: "Apakah kasir OMZETARA bisa dipakai saat internet terputus?",
    answer:
      "Jika sesi kasir dan katalog sudah terbuka, kasir dapat menyimpan transaksi tunai di perangkat. Saat koneksi kembali, aplikasi mencoba menyinkronkan transaksi. Periksa transaksi tertunda sebelum menutup shift. QRIS memerlukan koneksi internet.",
  },
  {
    question: "Bagaimana cara pelanggan memesan lewat QR?",
    answer:
      "Pemilik toko mengaktifkan pemesanan online. Pelanggan memindai QR menu toko dengan ponsel, memilih produk, lalu mengirim pesanan. QR menu berbeda dari QRIS yang digunakan untuk membayar.",
  },
  {
    question:
      "Apakah saya tetap bisa membayar selama libur Natal dan Tahun Baru?",
    answer:
      "Ya. Setiap 23–27 Desember dan 31 Desember–3 Januari (WIB), QRIS online dijeda karena penyesuaian jadwal pencairan. Anda dapat membayar tunai atau memindai QRIS langsung di kasir sesuai layanan toko. QRIS online kembali pada 28 Desember dan 4 Januari pukul 00.00 WIB. Jika sudah membayar, cek status bersama kasir sebelum melakukan pembayaran lain.",
  },
  {
    question: "Apa perbedaan pembayaran berhasil dan settlement?",
    answer:
      "Pembayaran berhasil berarti transaksi pelanggan sudah terverifikasi. Settlement adalah pencairan dana ke merchant yang jadwalnya dapat berubah saat libur. Lihat pengumuman di dashboard untuk merencanakan pencairan.",
  },
  {
    question: "Bagaimana menyalakan antrean beta?",
    answer:
      "Buka menu Toko → Antrean & layar. Aktifkan mode demo, tulis promosi atau pilih gambar atau video dari perangkat, lalu simpan. Tombol Antrean muncul otomatis di kasir untuk pesanan baru. Mematikan mode ini menyembunyikan antrean dan QR menu. Transaksi tetap nyata selama demo.",
  },
  {
    question: "Bagaimana cara memanggil pelanggan?",
    answer:
      "Pilih Antrean lalu Panggil atau Ulangi. K menandai pesanan langsung milik kasir tersebut di cabang aktif. O menandai pesanan online seluruh toko. Pastikan suara bahasa Indonesia tersedia di perangkat. Selesai antrean hanya menutup nomor. Perbarui status pesanan di menu Pesanan.",
  },
  {
    question: "Apa yang muncul di layar pelanggan?",
    answer:
      "Di web pilih Buka layar pelanggan dan pindahkan jendelanya ke monitor kedua. Di aplikasi, pilih Monitor 2 · Antrean untuk layar antrean dan Layar QRIS untuk pembayaran. Keduanya bisa aktif bersamaan melalui browser terpisah atau monitor kabel Windows. Untuk TV tanpa kamera, masukkan ID layar dan kode verifikasi pada halaman pairing. Promosi tampil di kanan atas monitor, bergantian dengan animasi OMZETARA. Video tetap berjalan sampai selesai saat nomor dipanggil. Atur pengulangan di Antrean & layar pelanggan. Klik dua kali pada layar antrean untuk masuk ke layar penuh jika browser mendukungnya. QR menu muncul jika toko menerima pesanan online. QR menu berbeda dari QRIS pembayaran.",
  },
  {
    question: "Bagaimana saya tahu pesanan sudah siap?",
    answer:
      "Buka tautan status dan ketuk Aktifkan suara & notifikasi. Simpan pintasan melalui menu browser atau Bagikan di Safari. Pantau halaman sampai pesanan siap. Menutup halaman atau pembatasan latar belakang bisa menghentikan pemberitahuan.",
  },
  {
    question: "Apakah bunyi gamelan berarti transaksi sudah lunas?",
    answer:
      "Selalu cocokkan nomor, jumlah dan status Lunas di sistem kasir. Nada juga digunakan untuk panggilan dan pembaruan pesanan online. Pemindaian QR saja tidak mengonfirmasi pembayaran.",
  },
  {
    question: "Bagaimana memasang kasir Windows?",
    answer:
      "Buka menu Unduh, jalankan installer untuk Windows 64-bit lalu ikuti panduan aktivasi. WebView2Loader.dll ikut dipasang. Sambungkan komputer ke internet untuk mengunduh WebView2 Runtime jika diperlukan.",
  },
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
      "Kami tidak membuat klaim sertifikasi kepatuhan pada situs ini. Ketentuan dan kebijakan terkini tersedia di halaman resmi.",
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-content px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <SearchJson
          data={{
            "@context": "https://schema.org",
            "@type": "FAQPage",
            inLanguage: "id-ID",
            mainEntity: faqs.map(({ question, answer }) => ({
              "@type": "Question",
              name: question,
              acceptedAnswer: { "@type": "Answer", text: answer },
            })),
          }}
        />
        <p className="eyebrow">FAQ</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Pertanyaan yang sering diajukan.
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted">
          Jika jawaban belum ada, hubungi kami. Kami berusaha menjelaskan
          batasan teknis dan komersial secara apa adanya.
        </p>
      </div>

      <div className="mt-8 max-w-3xl divide-y divide-line rounded-md border border-line bg-white">
        {faqs.map((faq) => (
          <details key={faq.question} className="group px-4 py-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
              {faq.question}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="mt-2 pr-8 text-sm leading-6 text-muted">
              {faq.answer}
            </p>
          </details>
        ))}
      </div>

      <div className="mt-8 rounded border border-line bg-paper px-4 py-4 text-sm leading-6 text-muted">
        Masih ada pertanyaan?{" "}
        <Link
          href="/contact"
          className="font-medium text-accent hover:underline"
        >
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
