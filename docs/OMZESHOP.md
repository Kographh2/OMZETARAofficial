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

## Profil, email dan Google

Jalankan [0046_shop_profiles.sql](../supabase/migrations/0046_shop_profiles.sql) setelah 0045. Foto disimpan sebagai WebP 256 × 256 privat per akun. Riwayat kredit menampilkan hingga 50 mutasi terakhir milik pengguna. Migrasi tidak menggabungkan saldo antarmerchant.

### 1. Google Auth Platform

1. Buka [Google Cloud Console](https://console.cloud.google.com/auth/overview), pilih proyek lalu buka Google Auth Platform. Isi Branding dengan nama OMZESHOP, email dukungan dan kontak pengembang. Gunakan URL halaman utama, privasi dan ketentuan yang aktif dan sesuai dengan layanan. Verifikasi domain yang diminta Google.
2. Pada Audience pilih External jika pelanggan umum boleh mendaftar. Selama Testing tambahkan email penguji. Sebelum peluncuran publikasikan aplikasi dan selesaikan verifikasi jika diminta Google.
3. Pada Data Access gunakan openid, email dan profile saja. Tidak perlu akses Gmail, Drive atau kontak.
4. Di Supabase Dashboard buka Authentication → Sign In / Providers → Google. Salin Callback URL proyek yang ditampilkan. Umumnya berbentuk `https://<project-ref>.supabase.co/auth/v1/callback`.
5. Di Google Auth Platform → Clients → Create Client pilih Web application. Masukkan `https://store.omzetara.biz.id` dalam Authorized JavaScript origins. Masukkan **Callback URL dari Supabase** dalam Authorized redirect URIs. Untuk pengembangan lokal dengan proyek Supabase hosted tambahkan origin `http://localhost:3000` dan gunakan callback Supabase proyek pengembangan.
6. Salin Client ID dan Client Secret ke provider Google di Supabase, aktifkan dan simpan. Jangan memasukkan secret ke Git, kode browser atau variabel NEXT_PUBLIC. Biarkan pemeriksaan nonce aktif.

### 2. Supabase

- Di Authentication → URL Configuration → Redirect URLs tambahkan `https://store.omzetara.biz.id/auth/callback` dan, hanya untuk pengembangan, `http://localhost:3000/omzeshop/auth/callback`. Pertahankan Site URL dan redirect aplikasi POS yang sudah dipakai. Hindari wildcard.
- Di Authentication → Sign In / Providers aktifkan Email, Google dan pendaftaran pengguna baru. Daftar memakai OTP email dengan pembuatan akun. Masuk melalui email hanya untuk akun yang sudah ada. Google menggunakan satu alur untuk pelanggan lama dan baru.
- Pastikan templat Magic Link dan Confirm signup memuat `<p>Kode verifikasi Anda <strong>{{ .Token }}</strong></p>`. Gunakan 6–10 digit. Pertahankan tautan untuk aplikasi lain. Periksa pengiriman SMTP dan limit OTP.
- Gunakan konfigurasi Supabase proyek yang sudah ada di server. Tidak ada ENV Google tambahan. Jika mengubah konfigurasi Next.js, lakukan deployment baru.
- Akses produksi dari domain toko. Jalur Google hanya diaktifkan untuk host toko dan localhost:3000 saat development. Aplikasi menukar kode PKCE di server, memeriksa akun toko, lalu membuka akun atau keranjang. Gunakan browser yang sama sepanjang login.

### 3. Uji penerimaan

Uji akun baru dan lama, OTP berawalan nol, pembatalan Google, akun diblokir, kembali ke keranjang, unggah/ganti/hapus foto, lalu keluar dan masuk sebagai pengguna lain. Pastikan foto dan mutasi akun pertama tidak muncul. Jika Google menunjukkan redirect_uri_mismatch, cocokkan URL Google dengan callback Supabase. Jika kembali ke beranda POS, periksa Redirect URLs di Supabase. Jika provider belum aktif, periksa Client ID, Client Secret dan audience penguji.

Referensi [Supabase Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [URL redirect](https://supabase.com/docs/guides/auth/redirect-urls), [OTP email](https://supabase.com/docs/guides/auth/auth-email-passwordless).

## Penilaian dan etalase

Jalankan [0047_shop_reviews.sql](../supabase/migrations/0047_shop_reviews.sql) setelah 0046. Tabel penilaian dilindungi RLS. Hanya server yang membaca ringkasan dan menyimpan ulasan melalui RPC. Jalankan tests/shop-reviews.sql pada basis data uji dengan fixture tests/shop-live.sql.

- Setelah masuk, pilih Akun → Buka toko. Pengajuan dan perubahan profil toko memerlukan persetujuan Admin OMZETARA sebelum tayang.
- Di Pesanan, konfirmasikan penerimaan barang, lalu pilih Beri penilaian untuk tiap produk. Satu penilaian berlaku untuk satu jenis produk per pesanan, termasuk jika jumlah belinya lebih dari satu. Komentar opsional tampil secara publik tanpa identitas pemesan. Detail produk menampilkan tiga komentar terbaru dan persentase dari seluruh penilaian yang memenuhi syarat.
- Beranda menunjukkan saldo per toko yang mengaktifkan kredit OMZEPAY. Geser daftar saldo lalu ketuk nama toko untuk membuka rincian di Akun.
