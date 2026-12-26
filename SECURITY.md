# Keamanan OMZETARA

## Pelaporan privat

Jangan membuka isu publik berisi kerentanan yang belum ditangani, data pelanggan, detail rekening, kode aktivasi, bukti transaksi asli, token, atau rekaman jaringan. Bila tersedia, gunakan **Security → Report a vulnerability** di GitHub. Jika menu tidak ada, hubungi pengelola melalui kanal privat yang sudah diverifikasi. Jangan mengirim rahasia melalui komentar, PR atau formulir umum.

Sertakan versi atau commit, komponen terdampak, perilaku yang diharapkan, dampak, waktu beserta zona waktu, dan langkah reproduksi minimal di lingkungan pengujian milik sendiri. Gunakan data buatan dan hapus pengenal pribadi. Pengelola perlu memeriksa ulang isolasi toko dan cabang, menambah tes regresi, lalu mengoordinasikan perbaikan sebelum publikasi teknis.

## Sebelum membagikan repositori

1. Jika kode tidak dimaksudkan untuk penggunaan ulang oleh publik, pertahankan visibilitas **Private** dan tinjau kembali pilihan MIT sebelum membagikan salinan. Periksa akses kolaborator, aplikasi terpasang, deploy key, fork dan token integrasi.
2. Gunakan autentikasi dua faktor. Berikan izin minimum. Batasi perubahan langsung, penghapusan dan force push pada cabang utama melalui ruleset. Wajibkan PR, pemeriksaan `repository` dan persetujuan peninjau lain jika tersedia.
3. Aktifkan [secret scanning dan push protection](https://docs.github.com/en/code-security/secret-scanning/introduction/about-push-protection) jika tersedia. Aktifkan Dependabot alerts, periksa perubahan dependensi beserta lockfile, dan evaluasi notifikasi secara berkala.
4. Atur izin GitHub Actions secara minimum. Jangan memberikan kredensial produksi kepada kode PR. Tinjau perubahan workflow dan skrip pemeriksaan secara manual. Pisahkan environment staging dan produksi. Gunakan persetujuan deployment untuk produksi jika tersedia.
5. Semua berkas dalam `public/` dapat menjadi unduhan publik. Periksa gambar panduan, QR, contoh struk, metadata gambar dan tangkapan layar secara visual. File lama `aplikasi/dekstop/SS/image.png` sudah terlacak. Abaikan foto debug baru dan tinjau gambar lama sebelum mengubah visibilitas repo.
6. Jangan memasukkan dump database, file HAR, profil WebView, artefak debugging, file penandatanganan atau hasil build mentah. Pengecualian installer resmi hanya berlaku untuk berkas rilis yang sudah diperiksa. Tinjau dan tanda tangani installer sebelum distribusi resmi. Jika ditandatangani, buat ulang metadata dari berkas final.
7. Jalankan pemeriksaan lokal pada indeks Git sebelum commit. GitHub Actions baru berjalan setelah kode dikirim. Rahasia yang terunggah tetap harus dianggap terpapar walaupun workflow gagal.

## Ketika rahasia atau data terlanjur dibagikan

1. Batasi akses dan hentikan distribusi artefak terkait. Catat pengenal commit, waktu, cakupan dan pihak yang perlu menangani insiden tanpa menyalin nilai rahasia.
2. Cabut atau rotasi kredensial pada penerbitnya. Ganti kata sandi akun uji yang pernah dibagikan, cabut sesi lama dan periksa akses admin. Koordinasikan penggantian kunci pembayaran dengan penyedia. Perbarui konfigurasi hosting dan pastikan kredensial lama tidak lagi berlaku.
3. Tinjau log akses, perubahan peran, perangkat berpasangan, webhook, order dan transaksi untuk menentukan dampak. Jangan menyalin payload mentah ke tiket. Eskalasikan risiko terhadap pelanggan kepada penanggung jawab keamanan dan privasi.
4. Hapus materi sensitif dari versi aktif, periksa artefak CI, cache, rilis dan salinan lain. Menghapus berkas dari commit terakhir atau menambahkannya ke `.gitignore` tidak membersihkan riwayat. Ikuti [panduan GitHub untuk data sensitif](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository). Koordinasikan perubahan riwayat dengan semua kolaborator.
5. Uji ulang akses, isolasi tenant, alur login dan pembayaran. Dokumentasikan penyebab, tindakan perbaikan dan pemantauan lanjutan.

## Batas pemeriksaan otomatis

`scripts/check-repository.mjs` menggunakan indeks Git. Skrip memeriksa nama berkas berisiko, sejumlah pola kredensial dalam teks, kesamaan dua berkas lisensi, dan kecocokan installer dengan metadata rilis. Nilai temuan tidak dicetak. Skrip tidak mengaudit seluruh riwayat, kode pihak ketiga, isi gambar atau rahasia dalam berkas biner. SHA-256 tidak membuktikan siapa penerbit berkas ketika metadata dan installer bisa diubah bersama.

Pemindaian, tinjauan kode, kebijakan GitHub, kontrol akses server dan pengelolaan rahasia perlu digunakan bersama. Pengaturan akun GitHub tidak berubah hanya karena dokumen ini ada.
