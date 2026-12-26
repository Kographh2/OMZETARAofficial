# QRIS di OMZETARA Kasir

## Persiapan server

1. Pastikan migrasi pembayaran termasuk 0010 sudah diterapkan. Perbarui API Fastify dan aplikasi Next.js yang menerima webhook.
2. Terapkan [migrasi 0020](../supabase/migrations/0020_branch_app_qris.sql) setelah 0018. Konfigurasi BinderPay tetap milik platform. Tidak ada kredensial toko yang harus diisi. Jika BINDERPAY_MERCHANT_TENANT_ID sudah diatur, hanya toko tersebut yang dapat diaktifkan.
3. Arahkan webhook BinderPay ke URL HTTPS aplikasi Next.js dengan jalur /api/payments/webhook/binderpay. Pastikan webhook dapat diterima dan tanda tangannya terverifikasi.
4. Gunakan tenant dan basis data uji terpisah untuk sandbox. QR sandbox tidak melunasi pesanan. Sebelum membuka layanan produksi, verifikasi penerimaan pembayaran dan rekonsiliasi bersama merchant.

## QRIS aplikasi per cabang

- Cabang baru mulai dengan QRIS aplikasi nonaktif. Jika platform belum menetapkan toko penerima dana, Admin OMZETARA membuka /super-admin/api#qris dan menyalakan cabang pertama milik toko yang disetujui. Pilihan ini mengikat satu toko untuk mencegah penerimaan dana gabungan lintas toko. Menonaktifkan seluruh cabang tidak memindahkan ikatan.
- Admin Toko membuka /applications#qris melalui Desktop & tablet, lalu menyalakan atau mematikan setiap cabang. Aplikasi memeriksa ulang saat mendapat fokus, setiap 30 detik, dan sebelum transaksi QRIS. API selalu memeriksa cabang saat menerbitkan QR baru.
- Mematikan sakelar hanya menghentikan tagihan baru di aplikasi. QR lama yang masih berlaku bisa dibuka dari Riwayat. Statusnya tetap mengikuti konfirmasi pembayaran yang sah. Pengaturan ini tidak mengubah kasir web, pemesanan mandiri, atau pembayaran tunai.

## Penggunaan di Windows

Unduh installer dari `/download`, jalankan pemasang, lalu buka OMZETARA Kasir dari Start Menu. Untuk monitor kabel, tekan Windows + P dan pilih Extend (Perluas). Pilih **Monitor 2 · Antrean** atau **Layar QRIS**, kemudian pilih **Gunakan monitor kabel**. Windows memakai monitor eksternal kosong. Dua tampilan kabel bersamaan membutuhkan dua monitor eksternal dalam mode Extend. Jika hanya ada satu, gunakan browser perangkat lain untuk layar kedua. Sambungan kabel lokal tidak perlu memasukkan kode.

## Pairing lewat TV Android, HP dan tablet

1. Terapkan migrasi Supabase berurutan sampai [0022](../supabase/migrations/0022_display_roles.sql). Deploy API dan web HTTPS dari versi yang sama. Pasang Windows 0.4.0 atau gunakan [build web tablet](../aplikasi/tablet/README.md) terbaru.
2. Aktifkan layar pelanggan di pengaturan toko. Untuk antrean, aktifkan juga mode beta di **Desktop & tablet**. Gunakan kasir yang teraktivasi di cabang yang benar.
3. Pilih **Monitor 2 · Antrean** untuk nomor, promosi dan QR menu. Pilih **Layar QRIS** untuk kode pembayaran. Klik **Hubungkan via browser** pada masing-masing pilihan.
4. HP atau tablet dapat memindai QR sesi. Jika TV tidak memiliki kamera, buka [halaman pairing](https://product.omzetara.biz.id/pairing/logincredential) di browser TV dan ketik ID layar 12 karakter dari kasir. Gunakan browser modern yang mengizinkan cookie dan JavaScript.
5. Masukkan enam karakter verifikasi dari dialog yang sama. Kode berlaku sekali selama tiga menit dengan maksimal lima percobaan. Jangan membagikan foto atau tautan pairing. Layar tidak perlu akun kasir.
6. Gunakan perangkat atau profil browser berbeda untuk kedua layar. Satu profil menyimpan satu cookie layar. Sesi maksimal delapan jam. QR baru mengganti sesi untuk fungsi tersebut saja. Tutup sesi lewat **Putuskan layar**. Jika kasir berhenti memperbarui sesi, layar menyembunyikan QR setelah 15 detik dan sesi berakhir setelah 45 detik.
7. Untuk pengujian terisolasi pada PostgreSQL kosong, jalankan berurutan `tests/queue-fixture.sql`, `tests/display-fixture.sql`, migrasi 0018, 0021, 0022 dan `tests/display-roles.sql`. Jangan menjalankan fixture pada database operasional.

Masukkan produk lalu pilih QRIS. Periksa nominal akhir di layar sebelum pelanggan memindai. Tunggu konfirmasi lunas dari server. Jika layar ditutup, buka kembali pesanan melalui riwayat.

Jika status masih menunggu atau perlu pemeriksaan, periksa transaksi di dashboard penyedia dan cocokkan referensi pesanan. Hindari menagih ulang atau menerima tunai sampai status dipastikan. QR kedaluwarsa di layar tidak membuktikan transaksi gagal.
