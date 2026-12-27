# Pemeliharaan OMZETARA · 0.10.0

## Untuk Admin OMZETARA

1. Masuk dan selesaikan verifikasi dua langkah. Buka **Pemeliharaan** di menu platform atau **Pengaturan → Kelola pemeliharaan**.
2. Pilih kanal secara terpisah sesuai kebutuhan.

| Web | Aplikasi | Hasil |
| --- | --- | --- |
| Nonaktif | Nonaktif | Penggunaan normal |
| Aktif | Nonaktif | Web menampilkan halaman pemeliharaan. Kasir aplikasi tetap berjalan. |
| Nonaktif | Aktif | Web tetap tersedia. Kasir menerima pemberitahuan yang bisa disembunyikan. |
| Aktif | Aktif | Web menampilkan halaman pemeliharaan dan kasir menerima pemberitahuan. |

3. Pilih status terjadwal, sedang dikerjakan, atau dalam pemeriksaan. Tulis pesan publik maksimal 350 karakter. Cantumkan layanan terdampak dan perkiraan waktu dalam WIB jika diketahui. Hindari informasi internal, kontak pribadi, atau data transaksi.
4. Simpan perubahan. **Terjadwal** hanya penanda status. Sakelar web langsung berlaku saat disimpan. Untuk pengumuman awal tanpa menutup web, aktifkan kanal aplikasi saja.
5. Periksa halaman `/maintenance` untuk melihat status tersimpan. Saat selesai, nonaktifkan kedua sakelar dan simpan.

![Pratinjau ponsel menggunakan data simulasi](kasir-010/pemeliharaan.png)

### Perilaku layar

- Admin OMZETARA yang terautentikasi dikecualikan dari penghalang pemeliharaan. Izin toko dan verifikasi dua langkah tetap berlaku. Login dan autentikasi tetap terbuka.
- Web memeriksa akses pada permintaan halaman. Tab yang sudah terbuka memeriksa setiap 30 detik. Halaman yang dialihkan ketika pemeliharaan berlangsung akan memuat ulang alamat awal setelah pemeliharaan berakhir. URL status yang dibuka langsung menampilkan status terbaru.
- Layar pelanggan yang dibuka lewat web juga terkena sakelar web. Jika toko ramai dan masih menggunakan layar browser, pilih pemeliharaan aplikasi saja bila memungkinkan.
- Aplikasi kasir memeriksa status saat dibuka, ketika sesi berubah dan setiap 60 detik. **Sembunyikan** mengecilkan pemberitahuan menjadi **Info pemeliharaan**. Pilihan berlaku selama sesi untuk revisi tersebut. Menyimpan revisi baru memunculkan kembali informasi. Pemberitahuan tidak tampil di monitor pelanggan bawaan.
- Kanal aplikasi tidak menghentikan layanan transaksi. API kasir dan webhook pembayaran tetap tersedia selama infrastrukturnya berfungsi. Gangguan layanan aktual dapat memengaruhi transaksi.
- Jika pemeriksaan status gagal, web mengutamakan ketersediaan dan aplikasi mempertahankan pemberitahuan terakhir. Gunakan otorisasi dan kontrol operasional tersendiri bila perlu menghentikan penulisan database.

## Publikasi

Terapkan [0030_maintenance.sql](../supabase/migrations/0030_maintenance.sql) satu kali pada database yang sudah sampai migrasi 0029. Periksa nilai lama `maintenance_mode` sebelum publikasi. Jika sudah aktif, pengaturan lama kini mencakup seluruh web.

Publikasikan web bersama API, manifest dan installer baru. Nomor versi tetap 0.10.0. Instal ulang paket Windows pada perangkat yang sudah menjalankan 0.10.0 lama karena updater hanya menawarkan versi lebih tinggi. Distribusikan ulang build tablet secara terpisah.

Uji pada lingkungan nonproduksi menggunakan akun platform dan akun toko terpisah. Untuk uji PostgreSQL terisolasi, gunakan database kosong dengan urutan `tests/maintenance.sql`, migrasi 0030, lalu `tests/maintenance-cases.sql`. Jangan jalankan fixture pengujian di produksi.
