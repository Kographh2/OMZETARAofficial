# OMZETARA Kasir 0.5.0

## Urutan rilis

1. Cadangkan database. Uji di staging dengan skema OMZETARA hingga migrasi 0022, termasuk fungsi create_order dan transition_order_status. Jalankan [0023_points_counter.sql](../supabase/migrations/0023_points_counter.sql) satu kali sebagai pemilik skema. Pastikan PostgREST sudah mengenali RPC baru. Checkout web versi ini memerlukan migrasi walaupun program poin belum aktif.
2. Deploy web Next dan Fastify dari revisi yang sama. Gunakan HTTPS. Pastikan NEXT_PUBLIC_APP_URL saat build menunjuk ke origin yang sama dengan menu pelanggan. Cookie pelanggan tidak lintas host. Periksa pengiriman email konfirmasi Supabase Auth dan URL tujuan konfirmasinya. Jangan mengubah kredensial BinderPay.
3. Distribusikan [installer Windows](../public/downloads/OMZETARA-Kasir-Setup-x64.exe) lewat /download dan terbitkan build tablet dari aplikasi/tablet/dist melalui saluran tablet yang digunakan toko.
4. Admin toko membuka /points, memilih rupiah per poin, mengaktifkan program, lalu menambahkan nama hadiah dan biaya poin. Kebijakan berlaku per toko untuk semua cabang. Hadiah diserahkan kasir secara langsung. Penukaran tidak mengubah harga katalog, pembayaran atau stok.
5. Uji dengan dua toko dan dua cabang terpisah. Periksa izin staff_profiles, QRIS cabang dan pemindai HID. Lakukan percobaan finansial di lingkungan uji yang disetujui. Transaksi sandbox tidak menghasilkan poin.

## Pembayaran di kasir

Pada 23–27 Desember dan 31 Desember–3 Januari WIB mulai musim 2026, pelanggan memilih QRIS di kasir. Pesanan baru ditandai saat checkout. Kasir membuka QRIS di kasir, mengetik nomor lengkap, memeriksa nama, item dan jumlah, lalu mengonfirmasi sebelum membuat QRIS. Di web buka detail Pesanan dan ketik nomor pelanggan. Jika keranjang aplikasi masih berisi transaksi lain, selesaikan terlebih dahulu.

Hanya konfirmasi pembayaran sah yang memberikan status lunas. Setelah itu kasir melanjutkan proses pesanan hingga selesai. Setelah periode berakhir, pembuatan QRIS di kasir untuk pesanan online ditutup. Tinjau sisa pesanan belum lunas dan riwayat pembayaran sebelum membatalkan atau meminta pemesanan ulang. Pesanan lama tanpa penanda tidak dikonversi otomatis.

## Poin

- Aktifkan ID dari Profil sebelum checkout. Cookie acak HttpOnly berlaku 365 hari untuk tamu atau 30 hari untuk akun. Database menyimpan hash. Gunakan browser dan host yang sama. Masuk dengan email terkonfirmasi untuk menggabungkan transaksi dan penukaran tamu ke akun. Penggabungan permanen. Tanpa akun, penghapusan data browser atau berakhirnya cookie dapat membuat saldo tidak dapat diakses.
- Pelanggan bisa menambahkan menu ke layar utama. Jika penyimpanan terpisah, hubungkan akun sebelum berganti browser atau perangkat. Gunakan akun yang sama setelah berpindah.
- Nilai poin dibulatkan ke bawah dari total pesanan berdasarkan tarif saat pesanan dibuat. Poin dihitung hanya jika ada pembayaran lunas. Refund atau pembatalan menghilangkan hak poin. Jika sudah ditukar, saldo dapat menjadi negatif. Menonaktifkan program mempertahankan riwayat.
- Untuk transaksi langsung yang sudah lunas, pindai QR anggota di halaman struk atau ketik kodenya. Pelanggan juga dapat memindai QR struk memakai kamera HP lalu mengonfirmasi klaim. QR struk adalah bukti pembawa sekali pakai selama tujuh hari. Jangan membagikan foto struk. Tunggu QR terlihat sebelum mencetak. Satu transaksi hanya dapat dikaitkan dengan satu anggota.
- Untuk hadiah, pelanggan memilih Tukar lalu menunjukkan QR. Kasir membuka Tukar poin atau /points, memeriksa nama hadiah dan biaya, lalu mengonfirmasi saat menyerahkan hadiah. QR anggota dan hadiah berlaku lima menit. QR baru membatalkan QR sebelumnya. Buka kembali Profil untuk melihat perubahan.

## Pengujian

Jalankan npm test dan npm --prefix aplikasi/dekstop test. Pada PostgreSQL sementara kosong jalankan tests/queue-fixture.sql, tests/points-fixture.sql, supabase/migrations/0023_points_counter.sql lalu tests/points.sql dengan penghentian saat error dan plpgsql.check_asserts aktif. Fixture menyimulasikan kontrak pesanan tanpa menghubungi penyedia. Jangan pernah memasang fixture pada database toko.
