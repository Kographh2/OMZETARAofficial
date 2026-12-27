import { pageMetadata } from "@/lib/public-search";
import { Guide } from "../guide";

export const metadata = pageMetadata("/panduan/kasir");

const chapters = [
  {
    id: "masuk", title: "Masuk ke toko", image: "login",
    alt: "Formulir masuk dengan kolom email dan kata sandi di sisi kanan",
    steps: [
      "Buka halaman Masuk. Gunakan email dan kata sandi akun yang diberikan admin toko, lalu pilih Masuk.",
      "Jika akun belum tersedia, minta admin toko mengundang Anda sebagai Kasir untuk cabang yang sesuai.",
    ],
  },
  {
    id: "ringkasan", title: "Buka kasir", image: "dashboard",
    alt: "Ringkasan toko dengan tombol Buka kasir di kanan atas dan daftar pesanan terbaru",
    steps: [
      "Periksa nama toko di menu kiri. Di ponsel, buka menu navigasi terlebih dahulu. Pastikan Anda berada di toko yang benar.",
      "Kembali ke Ringkasan dan pilih Buka kasir. Jika menu pengaturan tidak muncul di akun kasir, hubungi admin toko.",
    ],
  },
  {
    id: "kasir", title: "Catat penjualan", image: "pos",
    alt: "Kasir dengan pilihan cabang, katalog minuman dan satu Es Teh dalam Pesanan saat ini",
    steps: [
      "Pilih cabang di sebelah kolom pencarian. Cari nama produk atau SKU, lalu pilih produknya untuk memasukkan ke keranjang.",
      "Di Pesanan saat ini, gunakan tombol tambah atau kurang untuk mengatur jumlah. Pilih Dine-in, Bawa pulang, atau Ambil.",
      "Periksa total bersama pelanggan. Untuk tunai, terima uang terlebih dahulu, pilih Tunai, isi Uang diterima, lalu pilih Simpan transaksi. Jika pelanggan belum membayar, pilih Belum bayar.",
    ],
  },
  {
    id: "monitor-2", title: "Hubungkan Monitor 2", image: "pairing", width:1280, height:720,
    alt: "Contoh popup Monitor 2 di samping keranjang dengan QR dan kode simulasi",
    steps: [
      "Pada aplikasi kasir desktop atau tablet, pilih Monitor 2 di atas keranjang. Pindai QR yang muncul di aplikasi Anda dengan kamera HP atau tablet pelanggan. Gambar panduan ini hanya contoh.",
      "Buka tautan product.omzetara.biz.id dan masukkan enam karakter di bawah QR. Pilih Hubungkan layar. Kode berlaku tiga menit untuk satu kali pemakaian. Tidak perlu akun kasir.",
      "Setelah Layar terhubung muncul, tutup popup dan pilih QRIS saat menagih. Untuk mengakhiri sesi, pilih Monitor 2 lalu Putuskan layar.",
    ],
  },
  {
    id: "qris", title: "Terima QRIS", image: "monitor", width:1280, height:720,
    alt: "Simulasi monitor pelanggan dengan rincian belanja di kiri dan QR sandbox di kanan",
    steps: [
      "Jika QRIS sudah aktif dan kasir terhubung ke internet, pilih QRIS dan ikuti petunjuk untuk menampilkan kode pembayaran.",
      "Jika memakai monitor kabel di Windows, tekan Windows + P, pilih Extend (Perluas), lalu klik Monitor 2 dan Gunakan monitor kabel.",
      "Tunggu status Lunas dari sistem. Jika status masih menunggu, periksa pesanan sebelum menagih kembali. Memindai QR saja belum membuktikan pembayaran berhasil.",
    ],
  },
  {
    id: "pesanan", title: "Periksa pesanan", image: "orders",
    alt: "Tabel Pesanan dengan pencarian nomor serta kolom Pembayaran dan Status yang terpisah",
    steps: [
      "Buka Pesanan. Masukkan nomor pesanan lalu pilih Cari, atau gunakan filter seperti Menunggu dan Disiapkan.",
      "Baca kolom Pembayaran dan Status secara terpisah. Pesanan yang sudah lunas bisa saja masih menunggu untuk disiapkan.",
      "Buka nomor pesanan untuk melihat rinciannya. Setelah pesanan diserahkan, perbarui status sesuai alur toko. Saat berganti sif, pilih Keluar dari menu akun.",
    ],
  },
];

export default function CashierGuide(){
  return <Guide title="Kasir" description="Ikuti satu transaksi dari masuk ke toko hingga pesanan selesai." chapters={chapters} />;
}
