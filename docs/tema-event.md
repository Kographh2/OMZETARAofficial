# Tema event OMZETARA

Jalankan migrasi [0042](../supabase/migrations/0042_event_themes.sql) setelah 0041 dan deploy web berikut folder public/events. Tidak ada variabel lingkungan tambahan. Jika penyimpanan tidak tersedia, web memakai tampilan standar.

Buka `/super-admin/event` sebagai Admin OMZETARA. Kalender awal langsung aktif setelah migrasi dan deploy. Untuk menonaktifkan semua tema, hilangkan centang Aktifkan kalender lalu pilih Terbitkan jadwal. Untuk melewati satu acara, hapus dari jadwal sebelum menerbitkan. Pratinjau tetap bisa dipakai saat kalender mati.

Tanggal mulai dan akhir mengikuti WIB, termasuk hari terakhir. Tema dengan tanggal mulai terbaru mendapat prioritas dan untuk tanggal mulai identik, entri terakhir menang. Misalnya 8 Maret menampilkan Nyepi lalu 9 Maret kembali ke Ramadan. Tanggal tidak diulang otomatis setiap tahun. Gunakan Tambah untuk tahun berikutnya.

Tanggal hari raya mengikuti [SKB 2027](https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027/). Rentang tampilan di sekitar hari raya adalah pilihan editorial. Awal Ramadan 8 Februari mengikuti perkiraan [KHGT](https://khgt.muhammadiyah.or.id/kalendar-hijriah?year=1448). Cocokkan kembali awal puasa, Idulfitri dan Iduladha dengan pengumuman pemerintah.

Pengunjung hanya menerima tema aktif dari /api/event-theme. Perubahan biasanya terlihat dalam 90 detik di tab aktif. Tema tidak mengubah ketentuan transaksi, settlement ataupun jam operasional. Periksa web utama, dashboard dan menu toko di ponsel setelah deploy.

Ilustrasi orisinal dibuat dengan Python dan Pillow melalui `python scripts/event-art.py`. Tema menggunakan motif SVG, warna navigasi, tipografi, kartu dan tombol. Jam Tahun Baru menggunakan SVG dengan jarum bergerak. Ilustrasi lain menggunakan GIF dengan PNG untuk pengguna yang mengurangi gerak. Pratinjau menyimulasikan halaman web dalam ukuran lebar atau ponsel. Inspirasi visual dari [jam pergantian tahun Google Doodles](https://doodles.google/doodle/new-years-eve-2024/) dan [pedoman gerak Carbon](https://www.carbondesignsystem.com/building-blocks/foundations/motion/overview).
