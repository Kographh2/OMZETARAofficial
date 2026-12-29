# Checkout dan rekonsiliasi OMZETARA

## Transfer manual ke toko

Terapkan 0035_manual_transfer.sql setelah 0034_billing.sql dan rilis web yang sesuai. Penarikan toko di /super-admin/withdrawals terpisah dari penarikan pendapatan platform di /super-admin/platform. Saldo buku kas tidak membuktikan dana tersedia di rekening. Sebelum menyetujui, cocokkan kewajiban dan dana yang benar-benar tersedia. Jangan bayarkan lagi transaksi yang sudah diterima langsung oleh toko.

1. Pemilik mengajukan penarikan di /finance/withdrawals. Saldo langsung dicadangkan.
2. Admin OMZETARA memeriksa nominal, rekening dan nama penerima lalu menyetujui. Pilih Mulai transfer dan pastikan status berubah sebelum mengirim dana melalui bank.
3. Cek mutasi bank. Saat hasil belum pasti, biarkan status Sedang ditransfer. Jangan mengirim ulang meskipun halaman gagal dimuat.
4. Setelah berhasil, simpan referensi bank unik dan unggah bukti JPG atau PNG hingga 4 MB. Potong informasi pribadi yang tidak terkait sebelum mengunggah. Konfirmasi mencatat pengeluaran toko sekali. Bukti hanya tersedia melalui halaman terlindungi bagi admin platform dan admin toko terkait.
5. Jika transfer dipastikan gagal, tolak dengan alasan untuk melepas cadangan. Toko dapat melihat status, bukti atau alasan penolakan pada riwayat pengajuan.

Fitur mencatat transfer yang dilakukan di bank. Tidak ada instruksi transfer ke bank melalui API. Pengumpulan dana merchant independen ke rekening bersama memerlukan persetujuan penyedia dan tinjauan hukum tersendiri.

## Urutan rilis

1. Uji di staging dengan database terisolasi. Terapkan supabase/migrations/0034_billing.sql setelah 0033. Migrasi mengubah onboarding. Siapkan rilis web dan API yang sesuai dalam jendela pemeliharaan yang sama. Pastikan paket growth aktif, publik dan memiliki harga bulanan positif sebelum membuka pendaftaran.
2. Akun platform menggunakan konfigurasi BinderPay server yang sudah ada. Untuk toko milik merchant utama, isi BINDERPAY_MERCHANT_TENANT_ID dengan satu UUID tenants.id yang sama di server web dan API. Semua cabang toko itu menggunakan kredensial utama untuk VA. BINDERPAY_STORE_PROJECTS boleh dikosongkan. Perhatian, variabel UUID ini juga membatasi QRIS desktop ke toko tersebut. Jangan mengganti pemetaan saat ada tagihan aktif. Untuk toko independen, gunakan proyek settlement langsung yang disetujui. Di server web dan apps/api, isi BINDERPAY_STORE_PROJECTS dengan objek JSON berbentuk {"UUID_TOKO":{"partnerId":"ID_MERCHANT","privateKey":"PEM_MERCHANT"}}. Gunakan secret manager. Jangan menyimpan nilai asli di Git, aplikasi atau variabel publik. Partner ID unik per toko dan berbeda dari platform. Toko yang belum dikonfigurasi tidak menerima VA. Aktifkan kanal yang sesuai di masing-masing proyek. Cabang kasir menggunakan sakelar pembayaran digital yang sama dengan QRIS.
3. Daftarkan callback proyek ke https://www.omzetara.biz.id/api/payments/webhook/binderpay tanpa redirect. Pastikan domain dan kunci publik sesuai. Uji di sandbox melalui lingkungan terpisah. Callback sandbox tidak mengaktifkan lisensi atau melunasi transaksi. Pastikan penyedia mengonfirmasi pemetaan nominal dan biaya sebelum mengaktifkan produksi. API web dan kasir harus memakai lingkungan yang sama.
4. Setelah web dan API aktif, distribusikan 0.11.0. Uji QRIS lama, VA satu kali, referensi ganda, kedaluwarsa, kegagalan jaringan, konfirmasi callback dan pembatasan akses cabang. Rujukan https://binderpay.id/docs.

## Operasional

- Pemilik membuka /lisensi. Growth Rp0 diterapkan satu kali untuk pemilik baru yang memenuhi syarat. Admin mengatur durasi 0–12 bulan di /super-admin/platform. Nilai nol mematikan promo. Bonus berbayar mengikuti pengaturan platform. Tagihan berbayar menggunakan satu bulan per checkout.
- QRIS, Permata, BRI, Mandiri, BNI, NeoBank, Alfamart dan Indomaret tersedia untuk tagihan lisensi. VA toko hanya menerima lima bank tersebut. Jumlah akhir dan biaya mengikuti respons penyedia. Jika nominal, status, atau referensi berbeda, tahan aktivasi dan cocokkan transaksi dengan dashboard penyedia.
- Jika tagihan macet, kedaluwarsa atau dibayar tanpa konfirmasi, periksa ledger dan riwayat penyedia sebelum menerbitkan ulang. Jangan menganggap scan, tangkapan layar, atau notifikasi pelanggan sebagai konfirmasi. Pengembalian dana dan sengketa memerlukan rekonsiliasi manual.
- Laporan platform memisahkan pendapatan bruto lisensi dan biaya platform dari omzet merchant. Hanya masukkan dana bersih yang sudah diterima berdasarkan bukti mutasi dengan referensi unik per baris. Jangan mencatat piutang sebagai kas. Cadangkan saldo sebelum transfer, lakukan transfer di bank, kemudian konfirmasi dengan referensi bank. Batalkan reservasi hanya setelah memastikan bank tidak memproses transfer. Modul ini tidak melakukan transfer otomatis.
- Pengujian lokal menggunakan tests/billing.sql di database disposable dengan auth.uid() berdasarkan test.uid dan skema inti, serta tests/unit/billing.test.ts. Jangan menjalankan fixture pada database produksi.
