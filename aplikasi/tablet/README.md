# Kasir tablet

Versi web tablet memakai kode kasir di ../dekstop. Mode Vite tablet memilih platform aktivasi dan ruang penyimpanan tablet.

Dari root repositori jalankan `npm.cmd --prefix aplikasi/dekstop run build:tablet`. Sajikan isi aplikasi/tablet/dist pada root origin HTTPS khusus aplikasi. Daftarkan origin tersebut di API_CORS_ORIGINS. Untuk pengembangan jalankan `npm.cmd --prefix aplikasi/dekstop run dev -- --mode tablet`.

Lihat [panduan aktivasi](../../docs/AKTIVASI_APLIKASI.md).
