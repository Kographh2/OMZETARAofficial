# Pencairan dana saat Natal dan Tahun Baru

Jadwal musim 2026/2027 mengikuti pemberitahuan yang diberikan pengelola OMZETARA. Kebijakan menjeda QRIS online adalah keputusan operasional OMZETARA. Penyesuaian settlement tidak berarti seluruh jaringan pembayaran berhenti.

| Periode transaksi WIB | VA dan QRIS | Alfamart dan Indomaret |
| --- | --- | --- |
| 23–27 Desember 2026 | 28 Desember 2026 | 29 Desember 2026 |
| 31 Desember 2026–3 Januari 2027 | 4 Januari 2027 | 5 Januari 2027 |

## Informasi pelanggan

- Pengumuman tersedia pada 16 Desember–5 Januari. Ketuk rincian di banner untuk melihat jadwal lengkap. Seluruh batas tanggal mengikuti Asia/Jakarta.
- Pada 23–27 Desember dan 31 Desember–3 Januari, QRIS online dicoret dan dinonaktifkan. Pemesanan tetap mengikuti jam buka dan pengaturan toko. Pemesanan tunai tetap tunduk pada izin dan radius lokasi toko.
- Jika QRIS tersedia, pelanggan dapat memilih **QRIS di kasir**. Beri tahu kasir nomor pesanan. Tidak ada kode pembayaran yang diterbitkan melalui pilihan ini saat pelanggan mengirim pesanan.
- QRIS online dibuka kembali pada 28 Desember dan 4 Januari pukul 00.00 WIB, selama pembayaran toko aktif. Pemesanan langsung di POS tetap memakai pengaturan metode pembayaran yang berlaku.
- Status lunas berbeda dari waktu pencairan merchant. Jika dana pelanggan sudah terpotong, periksa pesanan sebelum meminta pembayaran lagi.

## Petunjuk kasir

1. Buka **Pesanan** di dashboard web kasir. Cocokkan nomor dan total transaksi. Jangan membuat pesanan kedua di POS untuk pesanan yang sama.
2. Untuk tunai, terima uang dan gunakan alur konfirmasi tunai biasa. Untuk pesanan QRIS di kasir yang belum dibayar, pilih **Tampilkan QRIS di kasir** pada bagian Pembayaran.
3. Tunjukkan kode dari layar kasir. Tunggu konfirmasi terverifikasi. Jangan menjadikan bukti pindai, tangkapan layar atau suara sebagai bukti pembayaran.
4. Jika sudah ada transaksi yang sedang diproses atau statusnya tidak jelas, periksa riwayat pembayaran dan hubungi pengelola toko sebelum melanjutkan. Kode yang sudah terbit sebelum jeda tidak dibatalkan otomatis di penyedia.

## Pemeliharaan tahunan

Jendela jeda berulang otomatis mulai musim 2026. Untuk tahun berikutnya tabel menandai tanggal pencairan sebagai **perkiraan**, termasuk bila tanggal jatuh pada akhir pekan. Setelah ada pemberitahuan resmi, perbarui `published` di [kalender](../src/lib/holiday-settlement.ts) dengan tahun Desember sebagai kunci. Urutan nilai adalah VA/QRIS Natal, ritel Natal, VA/QRIS Tahun Baru dan ritel Tahun Baru.

Jika rentang transaksi berubah, sinkronkan kalender, teks pengumuman, FAQ, dokumentasi dan pengujian. Jalankan `npm.cmd run typecheck`, `npm.cmd test` dan tes desktop. Deploy web dan distribusikan ulang build desktop serta tablet agar pengumuman dalam paket lokal ikut berubah. Waktu server menentukan penerimaan pesanan. Pastikan jam dan tanggal perangkat benar.

Sistem ini tidak menarik jadwal langsung dari BinderPay, tidak memindahkan dana, tidak mengaktifkan kanal pembayaran tambahan, dan tidak mengubah konfigurasi merchant.
