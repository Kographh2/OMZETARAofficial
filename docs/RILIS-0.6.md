# OMZETARA 0.6.0

## Peluncuran

Sesudah 0023, terapkan migrasi 0024_display_scan.sql, lalu rilis web dan Fastify bersama. Perbarui aplikasi kasir dan muat ulang layar pelanggan. Pastikan kamera mendapat izin di browser HTTPS. Layar yang hanya dihubungkan dengan kabel tetap dapat menampilkan QRIS dan antrean. Pemindai memakai perangkat berkamera dengan peran Layar QRIS yang dipasangkan melalui browser.

## Kasir dan pelanggan

1. Saat jeda QRIS online, pilih QRIS di kasir. Halaman pelanggan menampilkan QR nomor pesanan. QR ini hanya membantu pencarian.
2. Di aplikasi kasir buka QRIS di kasir dan pilih Pindai lewat layar QRIS. Periksa nomor, nama, item dan total. Jika perlu, centang Tampilkan juga QRIS di HP pelanggan. Kasir dan pelanggan menggunakan transaksi yang sama. QRIS sandbox tidak ditampilkan di HP pelanggan.
3. Konfirmasi untuk menerbitkan QRIS. Jangan serahkan pesanan berdasarkan hasil pindai. Tunggu status pembayaran yang terverifikasi.
4. Untuk transaksi langsung, buka struk dan pilih Pindai lewat layar QRIS. Pelanggan membuka QR di menu toko lalu menunjukkan QR anggota. Periksa kode yang terbaca dan tekan Masukkan poin. Untuk hadiah, buka Tukar poin lalu periksa hadiah sebelum menyetujui. Layar kembali otomatis setelah membaca QR atau setelah satu menit.
5. Pelanggan juga dapat membuka ikon toko di layar utama, memilih QR lalu Pindai QR struk, atau mengetik kode klaim. Gunakan perangkat yang sama atau hubungkan akun. Tautan kamera bawaan HP dapat terbuka di browser terpisah. Klaim hanya berlaku sekali.

## Promosi

Di pengaturan antrean beta masukkan teks atau tautan langsung media publik Supabase Storage. Format yang didukung adalah JPG, PNG, WebP, MP4 dan WebM. Gunakan media yang diizinkan untuk ditayangkan publik. Video berjalan tanpa suara. Saat pembaruan panggilan diterima, tampilan kembali ke antrean selama 15 detik. QR situs resmi tampil terpisah dari QR menu dan pembayaran.

## Keaslian rilis

Simpan kunci privat rilis secara terpisah dari Git dan cadangkan secara aman. Jalankan node scripts/provenance.mjs untuk memeriksa tanda tangan Ed25519 dan daftar SHA-256 sumber serta installer. Bandingkan sidik kunci publik dengan salinan tepercaya di luar repositori. Hanya pemilik kunci yang seharusnya menerbitkan ulang dengan opsi --sign. Arsip metadata dilindungi AES-256-GCM. Kode yang dipublikasikan tetap dapat disalin. Untuk membatasi akses, gunakan repositori privat dan pisahkan distribusi installer.

