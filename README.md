<p align="center">
  <img src="public/brand/omzetara-wordmark.svg" alt="OMZETARA" width="300">
</p>

# OMZETARA

**Urusan jualan, beres.** OMZETARA adalah sistem kasir untuk usaha dengan satu atau beberapa cabang. Pemilik mengelola katalog dan staf, kasir mencatat penjualan, dan pelanggan dapat memesan melalui QR menu. Setiap toko memiliki ruang data sendiri.

[Mulai lokal](#menjalankan-web-di-komputer-lokal) · [Aplikasi Windows](#aplikasi-windows) · [Keamanan](SECURITY.md) · [Dokumentasi](#dokumentasi-teknis) · [Lisensi MIT](lisensi.mit)

![Contoh tampilan katalog dan keranjang kasir Windows menggunakan data simulasi](public/downloads/kasir-windows.png)

> **Sebelum memublikasikan kode**, baca [SECURITY.md](SECURITY.md). Jangan mengunggah `.env`, data pelanggan, kunci privat, rekaman jaringan, QR aktivasi, atau token. Ganti kata sandi akun uji yang pernah dibagikan. Gunakan lingkungan terpisah untuk pengembangan dan produksi.

## Isi proyek

| Komponen | Fungsi | Implementasi |
| --- | --- | --- |
| Web | Situs publik, POS, dashboard toko dan platform | Next.js App Router, React, TypeScript, Tailwind CSS |
| API | Akses aplikasi, pesanan, pembayaran, perangkat dan pairing | Fastify, validasi Zod, route handler Next.js |
| Database | Data transaksi, keanggotaan, hak akses dan fungsi transaksi | PostgreSQL di Supabase, RLS dan RPC |
| Identitas dan berkas | Sesi, undangan staf, aset toko | Supabase Auth dan Storage |
| Layar pelanggan | Ringkasan transaksi, QRIS, antrean dan promosi | Browser, Supabase Realtime, polling dan layar Windows |
| Kasir Windows | Katalog, keranjang, transaksi, struk dan Monitor 2 | Tauri 2, Rust, Vite, React, WebView2 dan NSIS |
| Pemindai | Kamera ponsel dan pemindai yang bertindak sebagai keyboard | Aplikasi web melalui HTTPS |

### Peran dan batas akses

| Peran | Tugas utama | Batas akses |
| --- | --- | --- |
| `platform_super_admin` | Aktivasi lisensi, administrasi platform dan perangkat | Operasi platform melalui rute dan pemeriksaan khusus |
| `tenant_admin` | Cabang, produk, staf, pesanan, perangkat dan laporan | Toko tempat pengguna menjadi anggota aktif |
| `cashier` | Melayani transaksi, melakukan pemindaian, memanggil antrean | Toko, cabang dan izin yang diberikan |
| Pelanggan | Memilih menu dan memantau pesanan | Menu publik toko aktif dan tautan status untuk satu pesanan |

Keanggotaan, status lisensi dan izin operasi diperiksa di server. Pertahankan RLS saat membuat tabel baru. Setiap operasi dengan hak istimewa wajib membatasi data berdasarkan toko dan memeriksa identitas pemanggil. Jangan mengandalkan pilihan cabang atau nilai total yang dikirim browser.

## Menjalankan web di komputer lokal

### 1. Siapkan perangkat

- Git, Node.js 22 atau 24 dan npm. Perintah di bawah menggunakan PowerShell. Pada Linux dan macOS gunakan `npm` sebagai pengganti `npm.cmd`.
- Akses ke proyek Supabase pengembangan yang disetujui pemilik. Siapkan Auth, PostgreSQL, Storage dan Realtime. Jangan menguji transaksi pada data pelanggan produksi.
- Gunakan HTTPS untuk uji kamera dan pairing melalui ponsel. Alamat `localhost` pada ponsel merujuk ke ponsel itu sendiri.
- Rust dan WebView2 diperlukan untuk pekerjaan desktop. Pengembangan web dapat dilakukan terpisah.

### 2. Instal dependensi

Buka terminal di direktori utama repositori, yaitu direktori yang memiliki `package.json` dan `supabase/`.

```powershell
node --version
npm.cmd --version
npm.cmd ci
if (-not (Test-Path -LiteralPath .env) -and -not (Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env
}
```

Perintah tersebut mempertahankan konfigurasi lokal yang sudah ada. Instalasi desktop memiliki lockfile sendiri. Gunakan `npm.cmd --prefix aplikasi/dekstop ci` sebelum menjalankan tes desktop atau membangun aplikasi Windows.

### 3. Isi konfigurasi

Gunakan [.env.example](.env.example) sebagai referensi nama variabel. Untuk web, isi `.env.local` atau `.env` di root. Skrip pembuatan aplikasi Windows membaca `.env` di root. Gunakan satu sumber nilai per lingkungan dan hindari nilai yang saling bertentangan.

| Variabel | Kegunaan | Perlakuan |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Koneksi klien ke Supabase | Konfigurasi klien. Pastikan RLS dan kebijakan akses benar |
| `SUPABASE_SERVICE_ROLE_KEY` | Operasi administratif server | Rahasia. Hanya untuk server dan skrip yang berwenang |
| `NEXT_PUBLIC_APP_URL` | Origin aplikasi dan tautan pesanan | Gunakan origin HTTPS yang dapat diakses pelanggan saat rilis |
| `NEXT_PUBLIC_ROOT_DOMAIN`, `NEXT_PUBLIC_PRODUCT_URL`, `NEXT_PUBLIC_SCANNER_URL` | Routing domain dan navigasi | Sesuaikan dengan DNS serta konfigurasi hosting |
| `API_BASE_URL`, `API_CORS_ORIGINS` | Alamat API dan origin yang diizinkan | Batasi ke lingkungan yang diperlukan |
| `SUPER_ADMIN_WHATSAPP`, `NEXT_PUBLIC_SALES_WHATSAPP_NUMBER` | Kontak aktivasi dan penjualan | Gunakan kontak bisnis yang disetujui untuk tampil |
| `BINDERPAY_*` | Konfigurasi penyedia QRIS | Kelola di server. Jangan menyertakan kunci privat dalam aplikasi |
| `BOOTSTRAP_SUPER_ADMIN_*`, `DEMO_USER_*` | Bootstrap dan pengujian | Gunakan sementara di lingkungan yang tepat. Bersihkan sesudah digunakan |
| `OMZETARA_ALLOW_UNCONFIGURED` | Pengecualian konfigurasi web untuk pengembangan | Pertahankan `0` pada produksi |

Variabel berawalan `NEXT_PUBLIC_` dapat masuk ke kode browser. Perubahan konfigurasi publik setelah build dapat memerlukan build ulang. Simpan rahasia produksi di pengelola rahasia hosting. Jangan menempelkan nilai asli ke README, percakapan dukungan, PR, log atau tangkapan layar.

### 4. Siapkan database dan akun pertama

1. Konfirmasi target database dan siapkan cadangan yang dapat dipulihkan. Periksa riwayat migrasi yang sudah diterapkan.
2. Terapkan berkas yang belum dijalankan di [supabase/migrations](supabase/migrations/) sesuai urutan angka. Ikuti nama yang tersedia, termasuk lompatan dari `0018` ke `0020`. Jangan menjalankan ulang seluruh migrasi pada database yang sudah berisi data.
3. Periksa kebijakan RLS, bucket `tenant-assets`, konfigurasi Auth, URL pengalihan, SMTP dan Realtime. Uji dengan dua toko berbeda.
4. Bila platform membutuhkan admin pertama, isi variabel bootstrap sementara lalu jalankan `npm.cmd run bootstrap:super-admin`. Pastikan akun yang dituju benar. Hapus kredensial bootstrap dari lingkungan setelah verifikasi.
5. Untuk lingkungan pengembangan saja, tinjau [seed SQL](supabase/seed.sql) dan [skrip demo](scripts/seed-demo.mjs) sebelum memakai `npm.cmd run seed:demo`. Keduanya dapat menulis data. Jangan gunakan identitas pelanggan asli.
6. Aktifkan toko dan lisensi yang sesuai, siapkan cabang, produk dan akun kasir. Gunakan [panduan deployment](docs/SETUP_AND_DEPLOYMENT.md) untuk rincian.

> Berkas `tests/queue-fixture.sql` membuat struktur minimal untuk pengujian terisolasi. Jalankan hanya pada PostgreSQL sementara yang kosong. Berkas itu bukan migrasi Supabase.

### 5. Jalankan aplikasi

```powershell
npm.cmd run dev
```

Buka [http://localhost:3000](http://localhost:3000). Rute `/v1/*` dan `/health/*` tersedia melalui handler Next.js. Fastify juga dapat dijalankan sebagai proses terpisah untuk pengujian API.

```powershell
# Terminal kedua, dari root, jika menggunakan .env di root
$env:DOTENV_CONFIG_PATH = (Resolve-Path -LiteralPath .env).Path
$env:API_HOST = "127.0.0.1"
$env:API_PORT = "3001"
npm.cmd run api:dev
```

Untuk memeriksa respons API lokal, pilih alamat proses yang sedang diuji secara eksplisit. Tanpa variabel ini skrip verifikasi memiliki alamat bawaan layanan daring.

```powershell
$env:API_BASE_URL = "http://127.0.0.1:3001"
npm.cmd run verify:api
```

## Peta halaman

| Jalur | Tujuan |
| --- | --- |
| `/`, `/features`, `/pricing`, `/faq` | Informasi produk dan pertanyaan umum |
| `/download` | Installer Windows, panduan pemasangan dan checksum |
| `/panduan` | Panduan untuk admin toko dan kasir |
| `/login`, `/dashboard` | Masuk dan ringkasan toko |
| `/pos`, `/orders` | Transaksi dan pengelolaan pesanan |
| `/applications` | Aktivasi perangkat, QRIS cabang dan mode demo antrean |
| `/super-admin/api` | Pengelolaan akses aplikasi oleh admin platform |
| `/order/{slug}` | Menu pelanggan untuk toko aktif |
| `/order/{slug}/status/{token}` | Status satu pesanan. Perlakukan tautan sebagai informasi privat |
| `/scanner` | Pemindai yang perlu dipasangkan |
| `/pairing/logincredential` | Masuk dengan kode pairing Monitor 2 |
| `/qris/app/dekstop`, `/qris/app/tablet` | Layar pasangan aplikasi desktop dan tablet |
| `/display/antrean` | Layar antrean web dalam sesi kasir |

Ejaan `dekstop` dipertahankan sesuai struktur dan URL yang digunakan aplikasi. Daftar lengkap tersedia di [matriks rute dan domain](docs/ROUTES_AND_DOMAIN_MATRIX.md).

## Aplikasi Windows

Pengguna akhir dapat membuka menu **Unduh** di web atau **Desktop & tablet** di dashboard. [Installer Windows x64](public/downloads/OMZETARA-Kasir-Setup-x64.exe) dan [metadata versi, ukuran serta SHA-256](src/lib/windows-release.json) disimpan bersama.

1. Unduh installer dari sumber tepercaya. Bandingkan SHA-256 dengan metadata rilis yang telah diverifikasi.
2. Tutup aplikasi kasir yang sedang berjalan. Jalankan pemasang dengan akun Windows yang akan memakai aplikasi.
3. WebView2Loader.dll ikut dipasang. Jika WebView2 Runtime belum tersedia, sambungkan komputer ke internet. Pilih pintasan Desktop bila diperlukan.
4. Buka OMZETARA Kasir dari Start Menu. Minta aktivasi perangkat melalui Admin OMZETARA, hubungkan perangkat ke toko dan cabang yang tepat, lalu masuk menggunakan akun kasir.
5. Uji transaksi dengan data pengujian. Pastikan aplikasi dan layar pelanggan menunjukkan toko yang benar.

```powershell
Get-FileHash -Algorithm SHA256 public/downloads/OMZETARA-Kasir-Setup-x64.exe
Get-AuthenticodeSignature public/downloads/OMZETARA-Kasir-Setup-x64.exe |
  Select-Object Status, StatusMessage
```

Checksum mendeteksi perubahan berkas terhadap nilai pembanding. Verifikasi identitas penerbit memerlukan tanda tangan yang dapat dipercaya. Jangan menonaktifkan perlindungan Windows untuk melewati peringatan.

### Build untuk pengembang

Siapkan toolchain Tauri 2 di Windows x64, Rust, linker yang sesuai, Node.js, WebView2 dan konfigurasi publik yang valid. Pastikan `API_BASE_URL` menggunakan HTTPS untuk paket desktop dan `NEXT_PUBLIC_APP_URL` menunjuk ke origin menu pelanggan.

```powershell
npm.cmd --prefix aplikasi/dekstop ci
npm.cmd --prefix aplikasi/dekstop run typecheck
npm.cmd --prefix aplikasi/dekstop test
npm.cmd --prefix aplikasi/dekstop run build
npm.cmd --prefix aplikasi/dekstop run release:windows
```

Perintah rilis membangun NSIS dan memperbarui berkas unduhan beserta metadatanya. Periksa perubahan tersebut sebagai satu kesatuan. Jangan memasukkan service-role key, kata sandi database, atau rahasia payment gateway ke paket klien, sekalipun terenkripsi. Lihat [petunjuk desktop](aplikasi/dekstop/README.md) dan [status tablet](aplikasi/tablet/README.md).

## Alur operasional dan pengujian

### Pembayaran dan QRIS

- Aktifkan QRIS aplikasi sesuai kewenangan cabang. Sakelar cabang tidak memberikan persetujuan merchant baru dan tidak mengubah konfigurasi penyedia.
- Server menghitung nilai pesanan dalam rupiah bulat. Gunakan kunci idempotensi untuk pembuatan transaksi serta validasi referensi, tanda tangan dan jumlah saat memproses respons penyedia.
- Pemindaian QR, suara gamelan dan animasi konfirmasi tidak membuktikan dana diterima. Periksa status pembayaran yang diverifikasi di server. Jika jaringan putus, periksa pesanan yang sama sebelum meminta pelanggan membayar lagi.
- Pisahkan pendapatan platform dari transaksi toko. Jangan mengaktifkan penampungan dana lintas merchant atau skema submerchant tanpa persetujuan penyedia dan tinjauan hukum.
- DANA Gapura dan QRIS CPM Acquirer adalah integrasi berbeda. Pertahankan CPM dalam keadaan nonaktif hingga seluruh persyaratan dan persetujuan terpenuhi.

### Antrean beta dan layar kedua

Admin Toko membuka **Desktop & tablet → Antrean & layar pelanggan**, mengisi promosi dan mengaktifkan mode demo. Mode ini menambahkan antrean pada pesanan baru. **Transaksi tetap nyata**, jadi gunakan toko uji untuk demonstrasi.

| Nomor | Sumber | Pemanggilan |
| --- | --- | --- |
| K | Pesanan langsung | Kasir pembuat di cabang terkait |
| O | Pemesanan online | Antrean bersama pada tingkat toko |

Kasir dapat memilih **Panggil**, **Ulangi** dan **Selesai antrean**. Suara memakai sintesis bahasa Indonesia yang tersedia di perangkat. Penutupan nomor tidak melunasi atau menyelesaikan pesanan. Lakukan perubahan status melalui alur pesanan yang benar.

Layar pelanggan menampilkan nomor, promosi toko, identitas OMZETARA dan QR menu saat pemesanan online aktif. Monitor 2 · Antrean tetap menampilkan nomor selama pembayaran. Pasangkan Layar QRIS pada perangkat terpisah melalui browser atau kabel. Pelanggan dapat mengaktifkan suara dan menyimpan pintasan status pesanan. Browser dapat menjeda pembaruan ketika halaman berada di latar belakang atau ditutup.

### Pemeriksaan sebelum rilis

```powershell
npm.cmd run typecheck
npm.cmd --prefix apps/api run typecheck
npm.cmd test
npm.cmd --prefix aplikasi/dekstop test
npm.cmd run api:build
npm.cmd run build
```

Tes root mencakup web dan API. Tes desktop dijalankan terpisah. Untuk pengujian SQL antrean di PostgreSQL sementara, ikuti [panduan antrean](docs/ANTREAN_BETA.md).

| Skenario | Hasil yang perlu dibuktikan |
| --- | --- |
| Dua toko dan dua cabang | Pengguna tidak melihat atau mengubah data toko lain |
| Kasir tanpa akses admin | Permintaan administratif ditolak server |
| Lisensi tidak aktif | Operasi tulis dibatasi sesuai status akses |
| Pesanan dengan diskon dan pajak | Total dihitung ulang server dan konsisten pada struk |
| QRIS baru dipindai | Status tetap menunggu sampai ada konfirmasi yang sah |
| Webhook ganda atau terlambat | Pencatatan pendapatan tidak terduplikasi |
| Perangkat dicabut | Akses lama tidak dapat dipakai kembali |
| Mode antrean dimatikan | Tombol dan nomor menghilang setelah pembaruan tanpa menghapus pesanan |
| Rilis Windows | Versi, ukuran, checksum, pintasan dan pembukaan aplikasi sudah diperiksa |

## GitHub dan penanganan rahasia

### Sebelum commit

1. Jalankan `git status --short` dan pilih berkas satu per satu. Periksa gambar, dokumen dan data contoh secara manual.
2. Masukkan hanya perubahan yang hendak dikirim ke indeks Git. Contoh berikut khusus untuk pembaruan dokumentasi dan pemeriksaan repositori.
3. Tinjau hasil pemeriksaan. Bila menemukan rahasia, keluarkan berkas dari indeks dan tangani sesuai [prosedur insiden](SECURITY.md). Jangan menempelkan output sensitif ke GitHub.

```powershell
git add -- README.md LICENSE lisensi.mit SECURITY.md .gitignore scripts/check-repository.mjs .github/workflows/repository.yml
git diff --cached --name-status
git diff --cached --check
node scripts/check-repository.mjs
```

Pemeriksaan menggunakan indeks Git, sehingga perubahan yang belum dimasukkan ke indeks tidak ikut dinilai. Workflow [Pemeriksaan repositori](.github/workflows/repository.yml) menjalankan pemeriksaan yang sama sesudah push atau pada PR. Jadikan pemeriksaan ini wajib melalui ruleset bila tersedia. Aktifkan juga push protection untuk mencegah pengiriman pola rahasia yang didukung GitHub.

### Apa yang boleh masuk ke repositori?

| Materi | Perlakuan |
| --- | --- |
| Kode, migrasi, templat kosong dan lockfile | Tinjau lalu commit |
| Screenshot panduan dan data pengujian | Gunakan data buatan. Periksa QR, nama, nomor, alamat dan metadata |
| Installer unduhan resmi | Verifikasi asal, tanda tangan, isi dan checksum sebelum commit |
| Kunci privat, token, kata sandi dan `.env` | Simpan hanya di lingkungan yang diizinkan |
| Ekspor pesanan, backup, sesi perangkat dan log | Simpan di luar Git dengan akses terbatas |

`.gitignore` tidak menghapus berkas yang sudah dilacak atau riwayat lama. Jika data sensitif pernah terkirim, segera cabut atau rotasi kredensial dan periksa seluruh salinan. Jangan mengandalkan perubahan visibilitas repositori untuk membatalkan akses yang sudah terjadi.

## Deployment

1. Siapkan staging, konfigurasi DNS dan HTTPS, rahasia server, asal CORS, URL callback Auth dan konfigurasi penyedia yang disetujui.
2. Tinjau serta terapkan migrasi. Periksa izin fungsi database dan kebijakan RLS. Simpan rencana pemulihan jika migrasi gagal.
3. Deploy web dan API yang kompatibel. Jika API memakai handler Next.js, pastikan domain API meneruskan `/v1` dan `/health` ke handler yang benar.
4. Verifikasi login, order, nomor antrean, pairing, callback pembayaran dan pencabutan perangkat. Gunakan data uji serta lingkungan pembayaran yang diizinkan.
5. Terbitkan installer dan metadata yang cocok. Verifikasi hasil unduhan dari domain publik, lalu uji pemasangan di komputer Windows terpisah.
6. Pantau log teredaksi dan audit akses. Bila ada kegagalan pembayaran, hentikan alur terdampak dan lakukan rekonsiliasi sebelum mengulang transaksi.

## Pemecahan masalah

| Gejala | Pemeriksaan awal |
| --- | --- |
| API mengembalikan HTML | Periksa alamat API, routing domain, rewrite dan hasil `verify:api` |
| Login gagal setelah deployment | Periksa URL Supabase, konfigurasi Auth, redirect URL dan status akun |
| QR menu tidak muncul | Pastikan mode demo aktif, toko menerima pesanan dan URL menu dapat dijangkau |
| Panggilan tidak terdengar | Periksa volume, izin browser dan ketersediaan suara bahasa Indonesia |
| QRIS tidak tersedia | Periksa izin cabang, pemetaan merchant, status penyedia dan respons server tanpa menyalin kunci |
| Status belum diperbarui | Periksa koneksi, izin notifikasi dan apakah halaman masih berjalan |
| Hash unduhan berbeda | Hentikan distribusi dan cocokkan ulang artefak dengan metadata dari sumber tepercaya |

## Dokumentasi teknis

- [Arsitektur](docs/ARCHITECTURE.md) dan [kebutuhan produk](docs/PRODUCT_REQUIREMENTS.md)
- [Setup dan deployment](docs/SETUP_AND_DEPLOYMENT.md)
- [Keamanan dan peran](docs/SECURITY_AND_ROLES.md) serta [pelaporan privat](SECURITY.md)
- [Aktivasi aplikasi](docs/AKTIVASI_APLIKASI.md) dan [spesifikasi pemindai](docs/SCANNER_SPEC.md)
- [Pembayaran](docs/PAYMENTS.md), [QRIS desktop](docs/QRIS_DESKTOP.md) dan [antrean beta](docs/ANTREAN_BETA.md)
- [Dokumen legal](docs/LEGAL_TEMPLATES.md) dan [sumber halaman kebijakan](src/content/legal.ts)

Dokumen rancangan dapat memuat rencana fitur. Periksa kode, migrasi, konfigurasi dan hasil uji lingkungan tujuan sebelum menyatakan suatu integrasi aktif. Halaman legal aplikasi masih berstatus **template — review required**.

## Kontribusi

Baca [AGENTS.md](AGENTS.md) sebelum mengubah kode. Buat cabang terpisah untuk setiap pekerjaan, sertakan tes untuk perubahan perilaku dan jelaskan dampak terhadap data, migrasi, izin serta kompatibilitas klien. Gunakan contoh yang sudah disamarkan pada PR. Laporkan masalah keamanan melalui kanal privat sesuai [SECURITY.md](SECURITY.md).

## Lisensi dan identitas merek

Hak cipta © 2026 OMZETARA. Kode sumber dan dokumentasi pendamping yang dimiliki proyek ini dilisensikan dengan [MIT License](LICENSE). Salinan identik tersedia di [lisensi.mit](lisensi.mit).

MIT mengizinkan penggunaan, modifikasi, distribusi, penggunaan komersial dan penjualan salinan perangkat lunak dengan mempertahankan pemberitahuan hak cipta dan teks izin pada salinan atau bagian substansial perangkat lunak. Perangkat lunak disediakan sebagaimana adanya tanpa jaminan sebagaimana dijelaskan dalam teks lisensi.

Lisensi kode tidak memberikan akses ke layanan terkelola, akun, data pelanggan, kredensial atau kontrak penyedia pembayaran. Lisensi layanan toko dan akses platform dikelola terpisah. Penggunaan nama dan logo OMZETARA tidak boleh menyiratkan dukungan resmi tanpa izin. Periksa hak penggunaan aset merek, audio, font, gambar dan dependensi pihak ketiga sebelum mendistribusikannya kembali.
