# OMZETARA Kasir 0.10.0

## Panduan kasir

Masuk dengan akun kasir pada perangkat yang telah diaktivasi. Periksa nama cabang. Buka **Shift & Dapur → Shift & kas**, isi uang awal di laci, lalu pilih **Buka shift**. Buka shift sebelum penjualan pertama supaya penerimaan tunai tercatat pada operator yang tepat.

![Katalog kasir dengan contoh data toko](kasir-010/pos10.png)

### Pesanan dan dapur

1. Cari produk dengan F2. Klik bintang untuk menaruh produk di Favorit.
2. Setelah memasukkan produk, isi **Catatan dapur** bila perlu, misalnya “Sambal dipisah”. Catatan berlaku untuk satu pesanan.
3. Bila pelanggan belum selesai memilih, buka **Parkir → Parkir keranjang aktif**. Untuk mengambilnya kembali, kosongkan keranjang aktif lalu klik **Lanjutkan**. Periksa ulang harga dan stok. Keranjang parkir tersimpan di perangkat kasir.
4. Buka **Shift & Dapur → Dapur** untuk melihat pesanan lunas cabang. Papan diperbarui setiap 10 detik saat dibuka. Proses kartu dari Terima, Mulai masak, Tandai siap, hingga Sudah diserahkan. Periksa nomor dan catatan sebelum menyerahkan pesanan.
5. Buka **Pelanggan & layar** untuk mengakses alat pelanggan, antrean dan perangkat tampilan yang tersedia.

![Parkir keranjang dan riwayat sinkronisasi](kasir-010/park10.png)

### Tunai dan QRIS

- F8 lalu Enter membuka pembayaran tunai. F9 lalu Enter membuka QRIS penuh bila tersedia.
- Untuk pembayaran gabungan pada transaksi langsung, pilih **Tunai**. Masukkan bagian yang dibayar tunai. Centang konfirmasi setelah uang benar-benar diterima, lalu pilih **Lanjutkan dengan QRIS**. Sisa QRIS minimal Rp100 dan tetap mengikuti ketentuan penyedia.
- Contoh transaksi Rp127.000 dengan tunai Rp25.000 menghasilkan sisa QRIS Rp102.000 sebelum biaya penyedia. Simpan uang tunai terpisah sampai konfirmasi berhasil. Pelanggan cukup memindai sekali. Tunggu status lunas dari server.
- Menutup tampilan QRIS tidak membatalkan transaksi. Buka **Riwayat** untuk memeriksa pesanan yang sama. Jangan menarik pembayaran kedua jika konfirmasi belum jelas. Bila QRIS dipastikan gagal atau kedaluwarsa, cocokkan uang tunai dan kembalikan bagian yang telah diterima sebelum memulai pembayaran baru.
- Di Windows, aktifkan **Buka dialog cetak setelah lunas** bila ingin langsung memilih printer setelah transaksi berhasil. Konfirmasi cetak pada dialog sistem. Gunakan tombol cetak di struk untuk cetak ulang.

![Contoh konfirmasi bagian tunai dan sisa QRIS](kasir-010/split10.png)

### Jika koneksi terputus

Mode ini dipakai saat sesi dan katalog sudah terbuka. Aktivasi, masuk akun baru, pembayaran QRIS, dan pengiriman pesanan ke dapur memerlukan koneksi.

1. Pilih **Tunai**, periksa subtotal dan uang yang diterima. Pilih **Uang sudah diterima · Simpan tertunda** hanya setelah uang diterima.
2. Transaksi tersimpan lokal sampai server mengonfirmasi. Jangan menghapus data aplikasi, memindah perangkat, atau memasukkan ulang pesanan yang sama.
3. Pulihkan koneksi dengan akun, toko, dan cabang yang sama. Periksa **Parkir → Riwayat sinkronisasi tunai**. Aplikasi mencoba kembali kegagalan sementara. Gunakan **Coba lagi** setelah memeriksa penyebabnya.
4. Jika pajak, biaya, harga, atau stok menyebabkan perbedaan dengan server, periksa nomor pesanan di Riwayat dan cocokkan uang yang sebenarnya diterima. Jangan menganggap penjualan tertunda sudah lunas.
5. Selesaikan sinkronisasi sebelum menutup shift. Penerimaan dicatat pada shift aktif ketika transaksi dikonfirmasi server.

### Tutup kas

Hitung uang fisik dan cocokkan dengan modal awal ditambah penjualan tunai setelah kembalian serta porsi tunai transaksi gabungan yang lunas. QRIS penuh tidak masuk ke laci. Periksa pengembalian uang secara terpisah. Isikan alasan bila terdapat selisih. Pembayaran gabungan yang masih tertunda menahan penutupan shift.

## Panduan admin toko

Buka **Bahan & laba** di `/operasional`. Laporan dan stok bahan mencakup seluruh cabang toko.

1. Tambahkan bahan, satuan, isi kemasan, harga kemasan, serta stok awal dalam satuan yang sama. Contohnya 1.000 g biji kopi seharga Rp100.000. Catat pembelian berikutnya melalui isi ulang stok.
2. Tentukan resep per produk. Pemakaian 15 g per gelas memberi biaya bahan Rp1.500 per gelas. Saat dua gelas lunas, stok berkurang 30 g. Pembatalan atau pengembalian penuh mengeluarkan pemakaian dari perhitungan.
3. Catat pengeluaran operasional di luar biaya bahan yang sudah dihitung dalam HPP agar tidak terhitung dua kali.
4. Pilih periode WIB. Laba dihitung dari penjualan lunas setelah diskon dikurangi pajak, biaya platform, HPP, dan pengeluaran tercatat. Perhatikan label estimasi bila HPP lama dihitung memakai biaya saat ini atau belum tersedia.

## Urutan publikasi untuk pengelola

1. Periksa migrasi yang sudah diterapkan dan cadangkan database. Untuk instalasi yang sudah sampai 0025, lanjutkan sekali secara berurutan dengan [0026 playlist](../supabase/migrations/0026_queue_playlist.sql), [0027 pembayaran gabungan](../supabase/migrations/0027_split_payments.sql), [0028 shift dan dapur](../supabase/migrations/0028_operations.sql), dan [0029 bahan dan laba](../supabase/migrations/0029_ingredients.sql). Lewati migrasi yang sudah diterapkan. Jangan jalankan berkas fixture pengujian di produksi.
2. Publikasikan API dan web yang cocok dengan migrasi, termasuk manifest, metadata versi dan installer dari build yang sama. Pastikan endpoint operasi kasir dan pemeriksaan versi dapat diakses. Uji lebih dahulu pada lingkungan uji dengan penyedia sandbox.
3. Di Windows, selesaikan transaksi, periksa antrean lokal lalu pilih **Cek update**. Pastikan nomor 0.10.0 tampil sebelum memasang. Distribusikan build tablet secara terpisah.
4. Setelah verifikasi, Admin OMZETARA dapat mengirim pengumuman rilis melalui halaman pengumuman aplikasi. Isi pengumuman tidak boleh memuat data pelanggan atau kredensial.

### Pengujian regresi database

Gunakan PostgreSQL lokal kosong yang dapat dibuang. Jalankan berurutan `tests/queue-fixture.sql`, `tests/display-fixture.sql`, migrasi 0018, 0021, 0022, 0026, `tests/split-fixture.sql`, migrasi 0027–0029 dan `tests/split-payment.sql`. Pengujian ini memeriksa logika database dengan data simulasi. Verifikasi tanda tangan webhook diuji melalui tes API terpisah.
