import { pageMetadata } from "@/lib/public-search";
import { Guide } from "../guide";

export const metadata = pageMetadata("/panduan/admin-toko");

const chapters = [
  {
    id: "cabang", title: "Siapkan cabang", image: "form-branches", width: 360, height: 536,
    alt: "Formulir Cabang baru dengan nama, kode, alamat, telepon dan pilihan Cabang aktif",
    steps: [
      "Masuk dengan akun Admin toko. Buka Pengaturan toko, periksa informasi toko dan jam operasional, lalu pilih Simpan pengaturan jika ada perubahan.",
      "Buka Cabang dan periksa daftar cabang. Gunakan Ubah untuk memperbarui cabang yang sudah ada.",
      "Untuk lokasi baru, isi Nama cabang dan lengkapi kode, alamat serta telepon bila diperlukan. Centang Cabang aktif lalu pilih Tambah cabang.",
    ],
  },
  {
    id: "kategori", title: "Susun kategori", image: "admin-categories",
    alt: "Menu Kategori dengan formulir kategori baru dan kolom urutan tampil",
    steps: [
      "Di bagian Menu & stok, buka Kategori. Masukkan nama kelompok produk, misalnya Minuman.",
      "Atur Urutan tampil. Angka yang lebih kecil muncul lebih awal. Centang Tampilkan kategori lalu pilih Tambah kategori.",
    ],
  },
  {
    id: "produk", title: "Tambah produk dan stok", image: "admin-products-new",
    alt: "Halaman Produk baru dengan informasi produk, unggahan gambar serta pengaturan penjualan dan stok",
    steps: [
      "Buka Produk lalu pilih Tambah produk. Masukkan nama, kategori, dan harga jual dalam rupiah. Isi SKU bila menggunakan pemindai barcode.",
      "Centang Tersedia untuk dijual. Jika stok perlu dipantau, centang Lacak stok produk ini lalu isi Stok saat ini dan Ambang menipis.",
      "Pilih Buat produk. Periksa hasilnya di daftar Produk dan pantau persediaan melalui Inventaris.",
    ],
  },
  {
    id: "staf", title: "Undang staf", image: "form-staff", width: 340, height: 567,
    alt: "Formulir Undang staf dengan pilihan peran dan cabang",
    steps: [
      "Buka Staf. Di formulir Undang staf, isi nama dan email milik anggota yang akan diundang.",
      "Pilih Kasir untuk petugas transaksi. Berikan peran Admin toko hanya kepada pengelola yang memerlukan akses pengaturan.",
      "Pilih cabang tempat staf bekerja. Periksa kembali apakah akses Semua cabang memang diperlukan sebelum memilih Kirim undangan. Minta staf memeriksa emailnya.",
    ],
  },
  {
    id: "perangkat", title: "Hubungkan desktop atau tablet", image: "form-applications", width: 360, height: 288,
    alt: "Formulir Hubungkan aplikasi dengan kolom kredensial kosong dan nama kepala cabang",
    steps: [
      "Buka Desktop & tablet. Hubungi Admin OMZETARA untuk meminta QR aktivasi khusus perangkat dan cabang yang dituju.",
      "Tempel kode dari QR pada kolom Kredensial dari Admin OMZETARA. Isi Nama kepala cabang lalu pilih Buat kode perangkat.",
      "Masukkan kode yang muncul saat pertama membuka aplikasi sebelum masa berlakunya habis. Periksa status Terhubung di Akses cabang. Jangan bagikan kode atau QR kepada pihak lain.",
      "Di Desktop & tablet, buka QRIS aplikasi per cabang. Nyalakan sakelar di samping nama cabang. Jika akses belum diberikan, hubungi Admin OMZETARA. Pengaturan ini tidak mengubah pembayaran web.",
    ],
  },
  {
    id: "laporan", title: "Periksa laporan", image: "admin-reports",
    alt: "Laporan penjualan dengan pemilih rentang tanggal, ringkasan nilai dan tombol ekspor",
    steps: [
      "Buka Laporan. Isi Dari tanggal dan Sampai tanggal, lalu pilih Terapkan. Rentang maksimal 366 hari mengikuti waktu Jakarta.",
      "Penjualan toko menghitung pesanan yang sudah terverifikasi lunas di luar biaya platform. Jika hasil kosong, periksa rentang tanggal dan status pembayaran di Pesanan.",
      "Pilih CSV, Excel, atau PDF untuk mengunduh laporan periode tersebut. Simpan berkas di lokasi yang hanya bisa diakses oleh staf berwenang.",
    ],
  },
];

export default function AdminGuide() {
  return <Guide title="Admin Toko" description="Siapkan toko dan akses staf, lalu pantau hasil penjualan setiap hari." chapters={chapters} />;
}
