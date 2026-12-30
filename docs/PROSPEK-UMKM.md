# Prospek UMKM

Akses setelah deploy melalui https://pos.omzetara.biz.id/super-admin/prospek dengan akun Admin OMZETARA dan MFA. Folder halaman ada di `src/app/super-admin/(console)/prospek`. Kode pengiriman ada di `src/app/api/outreach`.

## Aktivasi

1. Terapkan migrasi 0040_outreach.sql setelah 0039. Pastikan Vault dan pg_net tersedia. Pastikan NEXT_PUBLIC_APP_URL di lingkungan produksi adalah origin HTTPS aplikasi sendiri. Pisahkan database pengujian dan produksi.
2. Buka Pengirim email. Masukkan host, port, alamat pengirim yang terverifikasi, nama pengguna dan password SMTP dari penyedia email promosi. Gunakan 465 untuk TLS sejak awal atau 587 untuk STARTTLS. Tombol Uji koneksi dan simpan memeriksa sambungan tanpa mengirim email.
3. SMTP Auth di dashboard Supabase melayani login dan pemulihan akun. Aplikasi tidak membaca password Auth. Gunakan kredensial terpisah untuk penawaran. Konfirmasikan reputasi domain, SPF, DKIM, DMARC dan izin penggunaan dari penyedia. Jangan memasukkan service role key, token akun Supabase, atau password dashboard sebagai password SMTP.
4. Periksa nomor WhatsApp penjualan dan email bantuan di pengaturan platform. Pratinjau mengambil jumlah bulan Growth dari platform_settings.growth_months. Nilai 3 menampilkan gratis tiga bulan untuk usaha baru yang memenuhi syarat. Nilai 0 menghapus kalimat promo.
5. Untuk uji pengiriman pertama, gunakan alamat sendiri dan catat izin pengujian. Jangan menggunakan alamat publik tanpa persetujuan.

## Mencari kontak

Cari nama wilayah administrasi seperti Bandung atau Kota Bandung. Nama wilayah yang sama dapat mencakup kota dan kabupaten. Pencarian menampilkan maksimal 60 objek [OpenStreetMap](https://www.openstreetmap.org/copyright) dari Overpass, diurutkan agar kontak email muncul lebih awal. Jangan menganggap semua hasil sebagai UMKM. Verifikasi kegiatan usaha, kontak dan wilayah. Tautan Google Maps membuka pencarian eksternal. Aplikasi tidak menyalin hasil Google Maps ke database. Kontak dari sumber lain dapat dimasukkan melalui formulir, bersama sumbernya.

## Email manual

Terapkan 0041_manual_outreach.sql setelah 0040. Klik Tambahkan ke daftar lalu Email manual. Periksa subjek dan pesan, pilih Buka aplikasi email dan kirim dari aplikasi tersebut. Jika aplikasi bawaan belum diatur, gunakan Salin isi email. Gunakan penyedia yang mengizinkan jenis pesan tersebut. Alamat publik tidak membuktikan persetujuan.

Setelah benar-benar mengirim, centang Saya sudah mengirim email ini lalu klik Catat sudah dikirim. Pencatatan tidak mengirim email tambahan. Status manual merupakan catatan admin. Kontak yang sudah dicatat, dihentikan, atau masuk antrean tidak lagi menawarkan tombol email manual.

## Pengiriman kampanye SMTP

- Setelah disimpan, alamat belum masuk kampanye. Catat tanggal dan referensi izin yang memang mencakup penawaran email. Jangan menulis password atau data sensitif pada catatan.
- Pilih kontak berstatus Siap dikirim, periksa pratinjau dan konfirmasi. Pengiriman berjalan di server setelah antrean tersimpan. Batas awal 20 alamat per 24 jam untuk seluruh platform. Tidak ada pengiriman ulang otomatis.
- Status Diterima SMTP hanya berarti server SMTP menerima pesan. Periksa laporan pengiriman dan bounce di penyedia. Gunakan Hentikan untuk kontak yang meminta berhenti atau alamat bermasalah. Penghentian mencegah antrean baru. Pesan yang sudah diproses penyedia tidak bisa ditarik kembali.
- Bila status tetap dalam antrean, periksa log pg_net dan akses HTTPS ke /api/outreach/send. Job kedaluwarsa setelah 10 menit. Jangan mencatat isi body job, token berhenti, atau kredensial. Periksa riwayat penyedia sebelum rekonsiliasi.
- Tautan berhenti membuka halaman konfirmasi. Aplikasi mendukung POST sekali klik melalui List-Unsubscribe-Post. Alamat yang sudah berhenti tetap diblokir ketika ditambahkan ulang.

## Pengujian

Jalankan tests/outreach.sql hanya pada database sementara dengan Vault dan pg_net tiruan. Tidak ada email nyata yang diperlukan untuk pengujian ini.
