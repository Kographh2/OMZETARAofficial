# Aktivasi kasir OMZETARA

## Urutan rilis

1. Terapkan migrasi melalui `0017_pos_installations.sql` di Supabase yang sama untuk web dan API. Periksa lisensi dan penugasan admin untuk setiap cabang. Aktivasi memerlukan tenant aktif dan lisensi aktif atau trial yang belum berakhir.
2. Atur NEXT_PUBLIC_APP_URL ke origin HTTPS dashboard. Isi SUPER_ADMIN_WHATSAPP dengan nomor internasional, misalnya diawali 62. Jika kosong, aplikasi memakai NEXT_PUBLIC_SALES_WHATSAPP_NUMBER. Nomor bersifat publik. Bangun ulang aplikasi bila nomor berubah. VITE_SUPER_ADMIN_WHATSAPP dapat mengganti nomor saat build aplikasi.
3. Di server API, tambahkan origin tablet dan origin WebView Windows (biasanya http://tauri.localhost) ke API_CORS_ORIGINS, dipisahkan koma. Pertahankan origin yang sudah ada. Batasi penerusan header IP ke proxy tepercaya dan terapkan juga pembatasan laju pada gateway.
4. Build tablet sesuai aplikasi/tablet/README.md dan Windows dari aplikasi/dekstop dengan `npm.cmd run tauri -- build`. VITE_OMZETARA_API_BASE_URL harus menuju API yang sama dan diizinkan CSP Tauri.
5. Rilis API, dashboard, dan aplikasi secara terkoordinasi. Klien lama dengan akun kasir tidak dapat mengakses endpoint tenant Fastify tanpa X-Device-Token. Login kasir tetap diperlukan.

## Penggunaan

- Di /super-admin/api pilih toko, cabang, admin dan platform. Unduh QR sekali pakai dan kirim pribadi ke penerima yang sudah diverifikasi. Halaman API teknis masih ada di /super-admin/api?technical=1.
- Admin yang dituju masuk ke dashboard sebelum memindai QR. Jika login menghilangkan kredensial, pindai ulang atau tempel kredensial di /applications. Isi nama kepala cabang lalu buat kode. QR berlaku 30 menit.
- Masukkan delapan angka dalam 5 menit di perangkat yang dimaksud. Jaga kerahasiaan kode. Halaman admin memeriksa status tiap tiga detik selama menunggu. Jika kode hilang, cabut akses lama dan terbitkan QR baru.
- Uji akun kasir cabang lain, penggunaan ulang kode, pencabutan akses, dan restart perangkat. Setelah pencabutan, permintaan kasir berikutnya ditolak. Buka ulang aplikasi untuk aktivasi baru.
- Windows menyimpan token di Credential Manager. Tablet menyimpan token instalasi di localStorage pada origin khusus. Token ini dapat disalin oleh pihak yang memiliki akses ke penyimpanan browser. Hapus akses dari dashboard jika perangkat hilang, berpindah tangan atau data browser dibersihkan.

## Windows HTTPS dan konfigurasi lokal

Build Windows membaca API_BASE_URL, NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY dari .env root melalui Node dan PowerShell. Nomor WhatsApp dibaca saat build Vite. Jalankan build di akun Windows yang akan memakai jalur cadangan Auth. Berkas auth.dpapi dienkripsi menggunakan DPAPI CurrentUser dan ditanamkan dalam EXE. Jangan mengirim .env atau folder build kepada kasir.

Aplikasi memeriksa /health/ready sebelum menampilkan status API terhubung. Aktivasi, validasi perangkat, sesi dan transaksi menggunakan HTTPS Windows ke host API. Saat API mengembalikan 503 AUTH_SERVICE_NOT_CONFIGURED untuk login atau refresh, hanya akun pembuat build yang dapat membuka konfigurasi publik terenkripsi dan mengakses Supabase Auth langsung. Akun lain memerlukan backend Auth yang sudah dikonfigurasi. Kredensial layanan, database dan pembayaran tetap berada di server.

Untuk distribusi ke komputer lain, deploy perubahan apps/api bersama adapter Next.js dengan konfigurasi Supabase di server. Pastikan /v1/auth/refresh tidak mengembalikan AUTH_SERVICE_NOT_CONFIGURED. Jangan menyalin token perangkat antar PC. Setiap instalasi tetap memerlukan kode sendiri.
