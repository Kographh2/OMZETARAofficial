# QRIS di OMZETARA Kasir

## Persiapan server

1. Pastikan migrasi pembayaran termasuk 0010 sudah diterapkan. Perbarui API Fastify dan aplikasi Next.js yang menerima webhook.
2. Di kedua server, gunakan konfigurasi BinderPay yang sama sesuai .env.example. Isi BINDERPAY_MERCHANT_TENANT_ID dengan UUID tenant pemilik akun merchant yang sudah disetujui. Satu konfigurasi hanya melayani satu tenant. Simpan kunci di server.
3. Arahkan webhook BinderPay ke URL HTTPS aplikasi Next.js dengan jalur /api/payments/webhook/binderpay. Pastikan webhook dapat diterima dan tanda tangannya terverifikasi.
4. Gunakan tenant dan basis data uji terpisah untuk sandbox. QR sandbox tidak melunasi pesanan. Sebelum membuka layanan produksi, verifikasi penerimaan pembayaran dan rekonsiliasi bersama merchant.

## Penggunaan di Windows

Ekstrak seluruh ZIP dan jalankan OMZETARA Kasir.exe bersama WebView2Loader.dll dalam folder yang sama. Untuk monitor kabel, tekan Windows + P dan pilih Extend (Perluas). Klik Monitor 2 lalu pilih Gunakan monitor kabel.

## Monitor 2 lewat HP atau tablet

1. Terapkan [migrasi 0018](../supabase/migrations/0018_qris_monitors.sql) setelah 0017. Deploy web Next.js pada HTTPS product.omzetara.biz.id dan API yang melayani POST /v1/monitors dengan proyek Supabase yang sama. Versi kasir tablet menggunakan [build web tablet](../aplikasi/tablet/README.md).
2. Di Pengaturan toko, centang Aktifkan layar pelanggan. Gunakan aplikasi kasir yang sudah diaktivasi untuk cabang tersebut. Buka Monitor 2 di atas keranjang.
3. Pindai QR pada popup dengan kamera perangkat layar pelanggan. Buka https://product.omzetara.biz.id/pairing/logincredential beserta fragmen dari QR, lalu masukkan enam karakter di bawah QR. Jangan membagikan tautan atau kode. Kode sekali pakai kedaluwarsa setelah tiga menit atau lima kesalahan.
4. Browser mendapat cookie khusus layar tanpa akun. Kasir desktop mengarahkan ke /qris/app/dekstop dan kasir tablet ke /qris/app/tablet. Biarkan halaman terbuka. Coba transaksi sandbox dan pastikan nominal cocok. Hindari transaksi nyata saat pengujian.
5. Putuskan layar dari aplikasi atau HP setelah selesai. Sesi berlaku maksimal delapan jam, satu layar per instalasi. QR baru mengganti sesi lama. Jika kasir berhenti mengirim pembaruan, QR disembunyikan setelah 15 detik dan sesi berakhir setelah 45 detik. Jika jaringan layar gagal, halaman menyembunyikan QR dan mencoba kembali.

Masukkan produk lalu pilih QRIS. Periksa nominal akhir di layar sebelum pelanggan memindai. Tunggu konfirmasi lunas dari server. Jika layar ditutup, buka kembali pesanan melalui riwayat.

Jika status masih menunggu atau perlu pemeriksaan, periksa transaksi di dashboard penyedia dan cocokkan referensi pesanan. Hindari menagih ulang atau menerima tunai sampai status dipastikan. QR kedaluwarsa di layar tidak membuktikan transaksi gagal.
