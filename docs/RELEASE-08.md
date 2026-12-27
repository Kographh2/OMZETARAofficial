# OMZETARA Kasir 0.8

## Publikasi

1. Terapkan `supabase/migrations/0025_platform_publications.sql` di proyek Supabase yang digunakan web. Tabel hanya menyimpan bio dan pemberitahuan publik terakhir. Jangan menulis informasi toko, kredensial, atau rincian transaksi. Perubahan ditulis melalui server setelah pemeriksaan peran Admin OMZETARA.
2. Deploy web bersama `src/lib/windows-release.json`, `public/downloads/latest.json` dan `public/downloads/OMZETARA-Kasir-Setup-x64.exe` dari satu build. Pastikan domain omzetara.biz.id dapat melayani ketiganya termasuk endpoint `/api/app-news`. Jangan cache respons API atau manifest di CDN.
3. Buka `/super-admin/bio` untuk mengubah judul, deskripsi, ikon Lucide dan urutan tautan. Pastikan nomor WhatsApp benar di `/bio` sebelum memasang URL di Instagram. Kolom ikon menggunakan nama komponen Lucide, misalnya Globe atau MessageCircle.
4. Pasang installer baru satu kali di perangkat Windows yang masih memakai versi 0.7 atau lebih lama. Tablet menerima pengumuman setelah memperbarui build tablet. Instalasi NSIS hanya berlaku di Windows x64.
5. Masuk ke `/super-admin/broadcasts`, cek versi yang tertulis di bawah detail perbaikan, pilih status, dan kirim. Aplikasi menggunakan Supabase Realtime dan cadangan pemeriksaan setiap 60 detik serta saat kembali online. Bila beberapa pesan terkirim ketika perangkat offline, hanya pesan terbaru yang ditampilkan.
6. Cek dua kasir di toko berbeda. Kasir dengan transaksi aktif harus mendapatkan penanda baru. Pastikan pemasangan tidak tersedia selama masih ada barang di keranjang. Akhiri transaksi sebelum mencoba pembaruan.

## Rilis berikutnya

Gunakan kunci penandatanganan Tauri yang sama. Simpan salinan privat di tempat aman dengan akses terbatas di luar repositori. Kehilangan kunci memerlukan distribusi manual installer yang mempercayai kunci pengganti. Tanda tangan updater berbeda dari sertifikat penerbit Windows.

Samakan versi di package.json, package-lock.json, Cargo.toml dan tauri.conf.json. Jalankan dari aplikasi/dekstop dengan toolchain Windows dan dependensi root terpasang.

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "$HOME/.tauri/omzetara.key"
npm.cmd run release:windows
```

Jangan mengirim file kunci ke web. Periksa kecocokan hash dan ukuran installer terhadap metadata rilis. Uji pembaruan dari satu versi lebih rendah pada perangkat uji. Pastikan file yang diubah ditolak. Jika pembaruan bermasalah, terbitkan perbaikan dengan nomor versi lebih tinggi dan gunakan status Dalam perbaikan selama persiapan.

