# OMZESHOP v1.0

## Penerapan

1. Cadangkan basis data dan jalankan migrasi sampai 0044, lalu 0045_shop_live.sql sebelum mengaktifkan aplikasi baru. Riwayat pembayaran uji tidak menjadi dana nyata. Periksa kembali anggaran promo dan katalog. Versi ini memanggil shop_state_v1 dan shop_run_v1.
2. Hubungkan store.omzetara.biz.id ke proyek Next.js yang sama melalui Domains di Vercel. Ikuti target DNS yang diberikan dan tunggu HTTPS aktif. Jalur alternatif tersedia di /omzeshop.
3. Pengguna masuk kembali setelah perubahan cookie. Di Supabase Auth periksa templat Magic Link dan Confirm signup yang digunakan proyek. Sertakan kode {{ .Token }} untuk login email. Pertahankan tautan yang diperlukan aplikasi lain pada proyek bersama. Uji pengguna lama dan baru.
4. Di /super-admin/merchant hubungkan proyek langsung milik merchant. Aktifkan QRIS untuk merchant dan kanal web di /pembayaran. Pastikan konfigurasi gateway produksi dan webhook bertanda tangan mengarah ke /api/payments/webhook/binderpay pada host produksi.
5. Di /super-admin/omzeshop setujui toko, lalu buka Pengaturan pembayaran. Masukkan slug toko POS dengan pemilik yang sama, nama bank dan empat digit akhir rekening terverifikasi. Periksa persetujuan penyedia sebelum aktivasi. Aktifkan kredit OMZEPAY hanya setelah persetujuan tertulis penyedia dan tinjauan hukum untuk layanan tersebut.
6. Periksa checkout dari akun pembeli lain. Toko sendiri tidak dapat dibeli dari akun pemilik. Pastikan pesanan QRIS tetap menunggu sampai webhook terverifikasi dan saldo hanya berubah sekali. Periksa transaksi tertahan dengan catatan penyedia sebelum melakukan koreksi.

## Operasional

- QRIS diterbitkan dari Pesanan setelah checkout. Selama kode aktif, ikuti waktu kedaluwarsanya. Pemindaian tidak mengubah status menjadi lunas.
- OMZEPAY adalah kredit pembeli per toko. Isi lewat QRIS Rp10.000 sampai Rp1.000.000. Kredit tidak dapat ditransfer, ditarik atau dipakai di toko lain.
- Dana QRIS dibayarkan langsung ke merchant. Saldo pencairan penjual hanya mencakup subsidi promo setelah biaya layanan Rp50 per pesanan, minimum nol. Rekonsiliasi sisa biaya secara terpisah. Transfer dilakukan manual setelah verifikasi rekening dan antrean hari kerja. Catat referensi bank setelah transfer berhasil.
- Tarif JNE dan J&T merupakan estimasi berdasarkan berat dan pengaturan tarif. Penjual memasukkan resi secara manual. GPS memerlukan izin perangkat kurir lokal.
- Untuk pengujian lokal gunakan basis data terisolasi. Jalankan tests/omzeshop.sql setelah 0044 dan tests/shop-live.sql setelah 0045 dengan fixture sebelumnya. Jangan jalankan fixture pada produksi.
