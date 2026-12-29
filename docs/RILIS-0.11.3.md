# OMZETARA 0.11.3

## Pencairan

Hentikan sementara transfer manual sampai migrasi 0038 dan verifikasi pengajuan lama selesai. Terapkan 0038_verified_withdrawals.sql setelah 0037. Cocokkan permintaan terbuka dan pembayaran terdahulu dengan mutasi rekening. Saldo digital terverifikasi adalah batas pengajuan. Status pembayaran dari gateway belum membuktikan settlement sudah masuk ke bank.

- QRIS membutuhkan transaksi produksi, referensi dan nominal yang cocok dengan webhook yang diproses. Pada transaksi campuran hanya porsi QRIS yang dihitung.
- VA membutuhkan tagihan produksi terbayar dan event yang sesuai. Lisensi masuk ke laporan platform secara terpisah.
- Saldo dikurangi biaya yang ditanggung merchant, biaya platform dan seluruh transfer sebelumnya. Permintaan aktif mencadangkan dana. Koreksi historis dapat menyebabkan saldo negatif. Jangan menghapus riwayat transfer untuk mengatasi selisih.
- Transaksi tunai, pemasukan manual, pembatalan, refund, sandbox, dan proyek yang mencairkan langsung ke rekening merchant tidak menambah saldo ini. QRIS lama tanpa bukti lengkap harus diperiksa terpisah.
- Sebelum transfer manual, muat ulang daftar pengajuan dan cocokkan nominal bersih dengan dana yang sudah masuk. Jika bukti bank berbeda atau transfer sudah berlangsung, rekonsiliasi dahulu. Penolakan di database tidak bisa membatalkan transfer bank yang sudah terkirim.
- Verifikasi menggunakan database sementara dengan tests/verified-funds.sql setelah data uji billing, merchant-channels dan payment-care. tests/manual-transfer.sql lama khusus untuk skema 0035 sebelum pengetatan.

## Notifikasi pesanan

Terapkan 0039_customer_push.sql pada Supabase dengan Vault dan pg_net. Rilis API dan web. Pastikan NEXT_PUBLIC_APP_URL menunjuk ke origin HTTPS produksi yang melayani /api/customer-push/send. Siapkan database terpisah untuk pratinjau. Saat pertama kali dibuka, endpoint konfigurasi membuat satu pasangan kunci VAPID. Kunci privat disimpan di Vault. Jika domain berubah, perbarui origin di customer_push_config melalui akses database yang berwenang. Lindungi akses ke tabel antrean pg_net dan jangan publikasikan isi subscription atau tautan pribadi status pesanan.

1. Buka status pesanan online di HP, tekan Izinkan notifikasi & suara. Di iPhone gunakan web yang ditambahkan ke layar utama.
2. Uji saat browser berjalan di latar belakang dan saat halaman ditutup. Verifikasi panggilan antrean, lunas, siap, selesai dan pembatalan. Ketuk notifikasi untuk membuka pesanan yang benar.
3. Buat pesanan berikutnya di browser dan origin yang sama. Izin mengikuti browser. Notifikasi tidak muncul bila pengguna mencabut izin atau sistem operasi membatasi pengiriman. Audio halaman bisa tetap memerlukan interaksi.
4. Pendaftaran dibatasi lima perangkat per pesanan dan berlaku maksimal 48 jam sejak pesanan dibuat. Pendaftaran kedaluwarsa dibersihkan saat pendaftaran berikutnya. Job pengiriman hanya sekali pakai, berlaku lima menit, tanpa retry otomatis. Pemantauan di halaman tetap berjalan jika pengiriman gagal.

## Kasir dan lisensi

Rilis API sebelum memperbarui kasir agar logo toko tersedia dari sesi kasir. Masuk kembali jika data lama masih tersimpan. Uji cetak dengan dan tanpa logo. Uji barcode Code 128 dengan scanner gerai. Pastikan nomor hasil pindai identik termasuk nol di depan. Jika sistem gerai tidak mendukung format tersebut, tunjukkan nomor pembayaran untuk input manual. Pemindaian barcode tidak mengubah status lunas.
