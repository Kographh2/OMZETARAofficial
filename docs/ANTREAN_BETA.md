# Antrean dan audio OMZETARA 0.3.0

## Rilis

1. Terapkan migrasi Supabase sampai `0022_display_roles.sql` di staging. Verifikasi peran, pemanggilan dan saluran Supabase Realtime sebelum produksi. Jangan menjalankan fixture pengujian pada database toko.
2. Deploy Fastify termasuk `POST /v1/queue`, lalu Next.js dengan `public/wastra.wav`, installer dan metadata rilis. Gunakan URL HTTPS toko melalui NEXT_PUBLIC_APP_URL saat build web dan desktop.
3. Instal versi terbaru dari /download. Aplikasi memerlukan koneksi ke API yang sudah diperbarui. Tidak ada perubahan konfigurasi BinderPay.
4. Admin Toko membuka **Desktop & tablet → Antrean & layar pelanggan**. Isi promosi dan aktifkan mode demo. Pengaturan berlaku untuk seluruh toko dan mencakup pesanan baru. Transaksi tetap nyata. QR menu memerlukan pemesanan online dan penerimaan pesanan toko aktif.

## Operasional

- K menunjukkan pesanan langsung. Angka K unik dalam satu toko pada hari Jakarta yang sama. Hanya kasir pembuat di cabang tersebut yang dapat memanggilnya. O menunjukkan pesanan online yang dilayani bersama di tingkat toko. Tiket lama yang belum ditutup dapat melanjutkan penomoran pada hari berikutnya.
- Pilih **Antrean → Panggil**. Perangkat kasir membacakan nomor melalui Web Speech API dengan bahasa id-ID. Periksa suara Indonesia dan volume perangkat. Gunakan Ulangi bila perlu. Jika sintesis suara tidak tersedia, panggil secara manual.
- Selesai antrean menutup tiket. Gunakan menu Pesanan untuk menandai pesanan siap atau selesai. Penutupan antrean tidak menyelesaikan pembayaran. Status selesai atau batal mengeluarkan nomor dari layar.
- Web menyediakan jendela layar terpisah yang tetap memerlukan sesi kasir. Gunakan layar kedua dalam kendali kasir. Untuk perangkat di tangan pelanggan, gunakan pairing Monitor 2. Layar antrean tetap menampilkan nomor ketika transaksi berjalan. Gunakan Layar QRIS untuk perangkat pembayaran terpisah. Lihat [petunjuk pairing](QRIS_DESKTOP.md). Jangan menampilkan QR aktivasi di area publik.
- Status pelanggan memakai pesan Realtime kosong per tiket untuk meminta data baru dari server. Pemeriksaan setiap empat detik juga memperbarui posisi, panggilan dan perubahan pengaturan. Tidak ada detail transaksi di pesan Realtime. Notifikasi memerlukan halaman berjalan dan izin browser. Pintasan layar utama tidak menjamin push ketika browser ditutup.
- Bunyi Wastra dipakai untuk pembayaran terkonfirmasi dan pembaruan pesanan. Periksa status server sebelum menyerahkan barang. Jangan mengandalkan audio sebagai bukti pelunasan.
- Matikan mode demo untuk menyembunyikan fitur pada pembaruan berikutnya. Riwayat pesanan tetap ada. Tiket yang belum ditutup dapat muncul kembali saat mode diaktifkan.

## Pengujian

Pada PostgreSQL sementara yang kosong, jalankan berurutan `tests/queue-fixture.sql`, `supabase/migrations/0021_queue_beta.sql` dan `tests/queue-beta.sql`. Fixture hanya meniru tabel yang dibutuhkan serta pengiriman sinyal Realtime. Uji dua akun kasir, dua cabang, satu pelanggan online dan satu perangkat pasangan di staging. Periksa pembatasan suara browser, izin notifikasi, dan pencabutan sesi.

Dokumen publik versi 1.1 masih berupa draf untuk ditinjau. Rujukan privasi untuk peninjau mencakup [UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.go.id/files/Salinan%2BUU%2BNomor%2B27%2BTahun%2B2022.pdf).
