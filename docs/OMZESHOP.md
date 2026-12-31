# OMZESHOP v1.0

## Penerapan

1. Cadangkan basis data dan jalankan migrasi sampai 0044, lalu migrasi 0045 sampai 0049 secara berurutan sebelum mengaktifkan aplikasi baru. Riwayat pembayaran uji tidak menjadi dana nyata. Periksa kembali anggaran promo dan katalog. Versi ini memanggil shop_state_v1 dan shop_run_v1.
2. Hubungkan store.omzetara.biz.id ke proyek Next.js yang sama melalui Domains di Vercel. Ikuti target DNS yang diberikan dan tunggu HTTPS aktif. Jalur alternatif tersedia di /omzeshop.
3. Pengguna masuk kembali setelah perubahan cookie. Di Supabase Auth periksa templat Magic Link dan Confirm signup yang digunakan proyek. Sertakan kode {{ .Token }} untuk login email. Pertahankan tautan yang diperlukan aplikasi lain pada proyek bersama. Uji pengguna lama dan baru.
4. Di /super-admin/merchant pastikan merchant sudah terhubung ke BinderPay OMZETARA. Merchant utama yang telah ditetapkan memakai konfigurasi platform. Merchant independen memakai proyek langsung masing-masing. Izin QRIS dan VA web mengikuti /pembayaran.
5. Di /super-admin/omzeshop setujui toko. Sistem memakai ID akun pemilik yang sama. Jika lebih dari satu merchant POS aktif terhubung ke akun itu, pilih nama yang tepat. Tidak perlu memasukkan slug atau menyalin kredensial.
6. Periksa checkout dari akun pembeli lain. Toko sendiri tidak dapat dibeli dari akun pemilik. Pastikan pesanan QRIS tetap menunggu sampai webhook terverifikasi dan saldo hanya berubah sekali. Periksa transaksi tertahan dengan catatan penyedia sebelum melakukan koreksi.

## Operasional

- QRIS diterbitkan dari Pesanan setelah checkout. Selama kode aktif, ikuti waktu kedaluwarsanya. Pemindaian tidak mengubah status menjadi lunas.
- OMZEPAY adalah saldo akun. Kredit toko lama hanya berlaku di toko asal. Tagihan toko yang sudah diterbitkan sebelum migrasi tetap diproses melalui referensi lama.
- Dana QRIS dan pembayaran gerai mengikuti proyek merchant OMZETARA yang terhubung. Saldo pencairan penjual hanya mencakup subsidi promo setelah biaya layanan Rp50 per pesanan, minimum nol. Rekonsiliasi sisa biaya secara terpisah. Transfer dilakukan manual setelah verifikasi rekening dan antrean hari kerja. Catat referensi bank setelah transfer berhasil.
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
- Beranda menampilkan saldo tersedia untuk akun yang masuk. Pilih OMZEPAY untuk melihat mutasi, tagihan aktif dan dana ditahan.

## Saldo akun OMZEPAY

Pasang [0048_omzepay_channels.sql](../supabase/migrations/0048_omzepay_channels.sql) setelah 0047. Koordinasikan perubahan dengan deployment aplikasi karena migrasi menghentikan penerbitan tagihan isi kredit toko lama. Pastikan endpoint webhook produksi menggunakan implementasi Next.js yang telah diperbarui sebelum mengaktifkan setoran.

Saldo dihitung di PostgreSQL dari transaksi milik akun terautentikasi. Penjualan merchant, kas toko, biaya kanal, subsidi, dan kredit per toko tidak menjadi sumber saldo ini. Tidak ada pemindahan saldo antar akun atau pembayaran ke penjual independen melalui saldo ini. Checkout memakai QRIS atau gerai BinderPay milik merchant terkait. Sisa kredit toko lama tetap dapat digunakan di toko asal. Jangan menerima setoran pelanggan jika manfaat dan pencairan dana belum siap.

### Pengaturan dan pemeriksaan sebelum rilis

- Konfigurasi database privat public.omzepay_config memiliki dua sakelar terpisah, deposits dan withdrawals. Keduanya nonaktif pada instalasi awal. Setelah migrasi 0049, Admin OMZETARA mengatur keduanya di /super-admin/omzeshop → OMZEPAY. Perubahan diaudit. Tidak ada kunci pembayaran baru. Gunakan konfigurasi pembayaran platform OMZETARA yang sudah ada.
- Tunggu persetujuan untuk penggunaan kanal isi saldo, tinjauan hukum dan kesiapan rekonsiliasi serta prosedur identifikasi nasabah. Jangan mengaktifkan transaksi nyata hanya untuk menguji tampilan. Dukungan pembayaran ritel biasa tidak membuktikan dukungan isi saldo atau tarik tunai.
- Jalankan tests/omzepay-channels.sql di database terisolasi dengan fixture tests/shop-live.sql. Uji integrasi resmi sebelum produksi. Pastikan notifikasi QRIS dan gerai mengarah ke /api/payments/webhook/binderpay. Referensi OPQ dan OPR dikhususkan untuk saldo pribadi. Jangan alihkan ke endpoint POS lama.
- Nominal Rp10.000 sampai Rp1.000.000 per permintaan. Satu tagihan aktif per akun. Bila biaya ditambahkan penyedia, total tagihan harus sama dengan nominal ditambah biaya. Hanya pokok yang masuk ke saldo setelah webhook terverifikasi. Transaksi kedaluwarsa atau akun yang diblokir saat pembayaran diterima masuk pemeriksaan.
- Jangan memindahkan dana dari merchant independen ke akun melalui perubahan tabel manual. Hanya tagihan platform dengan identitas dan nominal yang cocok dapat menambah saldo.

### Penarikan manual

Pemilik akun mengirim nama bank dan empat digit terakhir sebagai petunjuk pencocokan. Verifikasi identitas dan data rekening lengkap melalui prosedur terpisah yang aman. Petunjuk rekening saja tidak cukup untuk transfer.

Di /super-admin/omzeshop pilih OMZEPAY. Periksa permintaan, tolak jika verifikasi gagal atau setujui sebelum transfer bank. Pastikan status sudah disetujui sebelum membayar. Hanya petugas yang menyetujui dapat mencatat transfer dengan referensi unik setelah bukti bank diterima. Bila jaringan bermasalah, periksa mutasi bank dan audit sebelum melakukan tindakan apa pun. Jangan mengirim uang dua kali. Persetujuan tidak otomatis mengirim uang. Penolakan sebelum persetujuan melepaskan dana yang ditahan.

Rekonsiliasi manual diperlukan untuk pengembalian dana, transaksi dalam pemeriksaan dan transfer bermasalah setelah persetujuan. Pencairan melalui QRIS atau kasir minimarket tidak tersedia.

## Sinkronisasi otomatis pembayaran

Pasang [0049_shop_auto.sql](../supabase/migrations/0049_shop_auto.sql) setelah 0048 bersamaan dengan pembaruan aplikasi Next.js. Prosedur checkout lama diganti. Pastikan callback menunjuk ke /api/payments/webhook/binderpay pada deployment yang sama.

- Sistem mencocokkan toko yang disetujui dengan pemilik merchant POS saat migrasi, persetujuan toko, pendaftaran merchant, dan perubahan status POS. Tautan lama tetap dipertahankan. Status ditahan, pemilik berbeda atau akun diblokir tidak boleh dialihkan ke akun utama.
- Jika toko tidak muncul sebagai terhubung, periksa akun pemilik dan status aktivasi merchant di OMZETARA. Hak akses staf saja tidak memberikan hak menerima dana.
- Alfamart dan Indomaret memakai izin VA web dan sakelar pemeliharaan ritel. Pastikan kedua kanal tersedia di proyek BinderPay terkait. Pelanggan melihat kode dan barcode di Pesanan. Tagihan pesanan gerai berawalan OSR, sedangkan isi saldo berawalan OPR. Kode yang dipindai tidak otomatis menandakan lunas.
- Rekening pencairan subsidi mengikuti pengaturan rekening POS. Hanya nama bank dan empat digit terakhir yang ditampilkan. Periksa data rekening lengkap secara terpisah. Penarikan tetap menggunakan verifikasi dan transfer bank manual dengan referensi unik. Jangan menafsirkan kode gerai sebagai kode tarik tunai.
- Untuk pengujian di database terisolasi, jalankan tests/shop-auto.sql dengan fixture tests/shop-live.sql dan migrasi 0049. Jangan jalankan fixture pada produksi.
