# OMZETARA DESKTOP — PRODUCT BLUEPRINT & HERMES EXECUTION PROMPT

**Dokumen tunggal:** blueprint produk, arsitektur, spesifikasi UX, keamanan, pengujian, dan instruksi implementasi untuk Hermes.  
**Versi:** 1.0  
**Target aplikasi:** desktop kasir OMZETARA  
**Lokasi implementasi yang wajib:** `aplikasi/dekstop/`  
**Backend API target:** `https://api.omzetara.biz.id`

> **Instruksi penggunaan:** Letakkan file ini di repository OMZETARA dengan nama `aplikasi/dekstop/OMZETARA_DESKTOP_HERMES_BLUEPRINT.md`, lalu berikan seluruh isinya kepada Hermes. Pertahankan ejaan folder `dekstop` sesuai permintaan pemilik project.

---

# BAGIAN I — KONTEKS DAN TUJUAN PRODUK

## 1. Peran Hermes

Kamu bertindak sebagai Lead Desktop Application Engineer, Tauri Engineer, POS Product Engineer, Backend/API Integration Engineer, Security Engineer, dan QA Engineer.

Tugasmu adalah membangun aplikasi desktop OMZETARA yang khusus digunakan untuk **aktivitas kasir**. Aplikasi harus mengikuti proses bisnis, data, hak akses, dan tampilan POS web OMZETARA yang saat ini sudah berjalan.

Jangan membuat sistem POS baru yang berdiri sendiri dan memiliki aturan transaksi berbeda. Aplikasi desktop adalah client tambahan untuk sistem OMZETARA yang sama.

## 2. Konteks project

Repository utama Windows:

```text
D:\.01.production-web\OMZETARA_OpenCode_Blueprint\omzetara_opencode
```

Lokasi seluruh source code aplikasi desktop:

```text
aplikasi/dekstop/
```

Domain platform:

| Domain | Fungsi |
|---|---|
| `https://omzetara.biz.id` | Website utama, promosi, informasi layanan |
| `https://www.omzetara.biz.id` | Canonical website yang saat ini digunakan untuk website utama dan webhook pembayaran |
| `https://pos.omzetara.biz.id` | Aplikasi POS web merchant yang menjadi acuan perilaku dan alur kasir |
| `https://product.omzetara.biz.id` | Halaman publik produk/toko dan pemesanan pelanggan |
| `https://api.omzetara.biz.id` | API integrasi aplikasi desktop/tablet |

**Pemisahan yang wajib dipatuhi:**

- Aplikasi desktop menggunakan `https://api.omzetara.biz.id` sebagai base URL API.
- Jangan mengirim request pembayaran ke domain API desktop jika implementasi web saat ini memprosesnya melalui backend lain.
- Jangan menganggap root `api.omzetara.biz.id` harus menampilkan dokumentasi atau JSON. Periksa endpoint API sebenarnya, routing Vercel, DNS, CORS, dan kontrak API.
- Jangan mengarahkan webhook BinderPay ke `api.omzetara.biz.id`. Webhook pembayaran website yang sudah ada menggunakan `https://www.omzetara.biz.id/api/payments/webhook/binderpay`.
- Jangan mengubah domain atau URL webhook yang sudah berjalan tanpa bukti teknis dan persetujuan.

## 3. Tujuan aplikasi desktop

Aplikasi ini **khusus kasir**, bukan aplikasi administrasi bisnis lengkap.

Tujuan utama:

1. Kasir dapat login menggunakan akun OMZETARA yang memang memiliki hak akses kasir.
2. Kasir dapat memilih toko/cabang yang memang ditugaskan kepadanya, apabila sistem web mendukung penugasan cabang.
3. Kasir dapat melihat produk dan harga yang diizinkan untuk cabangnya.
4. Kasir dapat memasukkan produk ke keranjang dan memproses transaksi.
5. Kasir dapat menggunakan metode pembayaran yang memang didukung dan diaktifkan oleh backend OMZETARA.
6. Kasir dapat melihat hasil transaksi dan mencetak struk.
7. Aplikasi dapat berkomunikasi secara aman dengan backend OMZETARA.
8. Aplikasi terasa nyaman untuk layar desktop dan touchscreen.

## 4. Batasan produk: khusus kasir

Jangan membuat atau menampilkan modul berikut sebagai fitur utama aplikasi desktop:

- Super Admin platform.
- Pembuatan dan pengelolaan lisensi.
- Pengaturan paket/langganan.
- Pengelolaan seluruh merchant.
- Pengaturan legal/perusahaan platform.
- Pengaturan master bisnis yang hanya boleh dilakukan owner/admin.
- Pengelolaan pengguna dan role tingkat admin.
- Dashboard keuangan owner.
- Manajemen integrasi payment gateway.
- Pengaturan environment atau API key.
- Modul inventori lanjutan yang hanya boleh digunakan admin.
- Pengaturan global platform.

Jika akun yang login bukan role kasir atau tidak mempunyai permission POS yang sesuai, tolak akses dengan pesan yang jelas. Jangan menaikkan privilege akun secara otomatis.

Aplikasi boleh menyediakan fungsi operasional kasir seperti transaksi, pencarian produk, pelanggan, pembayaran, struk, riwayat transaksi yang diizinkan, dan shift kasir apabila fitur shift memang sudah tersedia di web.

---

# BAGIAN II — ATURAN UTAMA SEBELUM CODING

## 5. Audit wajib terhadap website yang sekarang

Sebelum membuat komponen, baca repository OMZETARA dan telusuri POS web yang sudah berjalan. Jangan mengandalkan asumsi dari nama file atau penjelasan ini saja.

Audit sekurang-kurangnya:

- Login, session, refresh token, logout, dan pemulihan session.
- Role dan permission kasir.
- Tenant dan branch context.
- Produk, kategori, varian, modifier/add-on jika tersedia.
- Harga, pajak, service charge, diskon, dan pembulatan.
- Keranjang dan kalkulasi total.
- Pembuatan order/transaksi.
- Metode pembayaran dan status pembayaran.
- Integrasi QRIS yang sudah berjalan.
- Alur tunai dan konfirmasi pembayaran tunai yang sudah tersedia.
- Riwayat transaksi dan detail transaksi.
- Struk dan format cetak.
- Shift/open cash drawer/closing jika memang ada.
- API desktop/tablet yang sudah tersedia.
- Skema Supabase dan RPC yang dipakai POS web.

Gunakan implementasi web sebagai **source of truth**. Catat file, fungsi, endpoint, enum status, tabel, dan permission yang benar-benar ditemukan.

Jangan membuat endpoint, nama kolom, role, enum, atau payload baru berdasarkan tebakan.

## 6. Aturan perlindungan project yang sudah berjalan

Sebelum perubahan:

1. Jalankan `git status --short` dan catat perubahan lokal yang sudah ada.
2. Jangan menimpa perubahan pengguna yang belum di-commit.
3. Jangan menghapus atau memindahkan source website yang ada.
4. Jangan memindahkan aplikasi desktop keluar dari `aplikasi/dekstop/`.
5. Jangan mengubah konfigurasi root Next.js, package manager, Vercel, atau Supabase kecuali benar-benar dibutuhkan dan dampaknya dijelaskan.
6. Jangan mengubah BinderPay QRIS MPM, webhook BinderPay, QRIS CPM, atau RSA implementation yang telah berfungsi.
7. Jangan membuat jalur pembayaran alternatif di client desktop.
8. Jangan mengubah schema database tanpa migration baru yang kompatibel dan bukti kebutuhan.
9. Jangan menjalankan migration atau operasi tulis ke production secara otomatis.
10. Jangan deploy otomatis.

Semua source code client desktop harus berada di `aplikasi/dekstop/`. Perubahan backend hanya boleh dilakukan jika endpoint desktop memang belum tersedia atau ada kekurangan yang terbukti. Perubahan backend harus kecil, terpisah, terdokumentasi, dan tidak mengubah perilaku POS web yang sudah benar.

---

# BAGIAN III — ARSITEKTUR TEKNIS

## 7. Bentuk aplikasi yang direkomendasikan

Gunakan **Tauri 2 + React + TypeScript + Vite** sebagai arah implementasi awal karena aplikasi ditujukan sebagai aplikasi desktop native yang ringan dan perlu mengakses fasilitas OS seperti printer dan penyimpanan kredensial.

Namun, sebelum memilih atau memasang dependency:

- Periksa versi Rust dan Cargo yang tersedia.
- Periksa apakah Tauri 2 sudah digunakan di repository atau subproject terkait.
- Periksa Node.js dan package manager.
- Periksa OS target dan toolchain Windows.
- Periksa dependency yang sudah tersedia.
- Jangan upgrade dependency root yang tidak terkait.
- Jika ternyata repository memiliki standar desktop lain yang sudah terbukti, jelaskan temuannya sebelum memilih pendekatan berbeda.

**Prioritas platform:** Windows 10/11 desktop. Buat UI responsif agar tetap nyaman untuk tablet/touchscreen apabila nantinya dibutuhkan. Jangan mengklaim dukungan macOS/Linux sebelum build dan pengujian platform tersebut dilakukan.

Aplikasi harus menjadi project terisolasi. Package, konfigurasi build, dan dependency desktop berada di dalam `aplikasi/dekstop/` sehingga tidak mengganggu website Next.js di root repository.

## 8. Struktur direktori target

Gunakan struktur berikut sebagai rancangan. Sesuaikan dengan kebutuhan teknis nyata, tetapi jangan menaruh source desktop di luar folder target.

```text
aplikasi/
└── dekstop/
    ├── README.md
    ├── package.json
    ├── package-lock.json / pnpm-lock.yaml (ikuti package manager yang dipilih)
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json
    ├── .env.example
    ├── public/
    │   ├── icons/
    │   └── assets/
    ├── src/
    │   ├── app/
    │   ├── components/
    │   │   ├── layout/
    │   │   ├── pos/
    │   │   ├── cart/
    │   │   ├── payment/
    │   │   ├── receipt/
    │   │   └── scanner/
    │   ├── features/
    │   │   ├── auth/
    │   │   ├── cashier/
    │   │   ├── products/
    │   │   ├── orders/
    │   │   ├── payments/
    │   │   └── shifts/
    │   ├── lib/
    │   │   ├── api/
    │   │   ├── auth/
    │   │   ├── permissions/
    │   │   ├── storage/
    │   │   ├── printing/
    │   │   └── validation/
    │   ├── hooks/
    │   ├── stores/
    │   ├── styles/
    │   └── types/
    └── src-tauri/
        ├── Cargo.toml
        ├── tauri.conf.json
        ├── capabilities/
        ├── icons/
        └── src/
            ├── main.rs
            └── lib.rs
```

Tidak perlu membuat file kosong hanya untuk mengikuti contoh struktur. Buat struktur yang digunakan benar-benar oleh aplikasi.

## 9. Arsitektur komunikasi

Alur wajib:

```text
OMZETARA Desktop (Tauri + React)
          |
          | HTTPS API requests
          v
https://api.omzetara.biz.id
          |
          v
OMZETARA backend/API layer
          |
          +---- Authentication & authorization
          +---- Tenant/branch validation
          +---- POS products and pricing
          +---- Order and payment services
          +---- Receipt/transaction data
          |
          v
Existing Supabase database and RPC
```

Ketentuan:

- Desktop client hanya berkomunikasi dengan backend melalui API OMZETARA.
- Jangan menghubungkan desktop langsung ke Supabase menggunakan service-role key.
- Jangan memasukkan Supabase service role key, BinderPay private key, atau secret server ke aplikasi desktop.
- Gunakan endpoint yang sudah tersedia dan dipakai web jika kontraknya sesuai.
- Jika endpoint khusus desktop memang dirancang di `api.omzetara.biz.id`, gunakan endpoint tersebut setelah memverifikasi path dan kontraknya.
- Jangan menganggap base URL berarti semua endpoint tersedia di root domain. Temukan path aktual dari source code dan konfigurasi deployment.
- Verifikasi HTTPS, DNS, CORS, auth, refresh, rate limit, dan response format.
- Jangan menambahkan `Access-Control-Allow-Origin: *` sebagai solusi cepat untuk endpoint yang membawa session/token. Batasi origin sesuai kebutuhan dan dokumentasikan bahwa desktop Tauri memiliki origin berbeda dari browser web.
- Untuk Tauri, ikuti mekanisme origin/CSP dan permission yang didukung Tauri versi yang dipilih.

Runtime config yang disarankan:

```text
VITE_OMZETARA_API_BASE_URL=https://api.omzetara.biz.id
```

Untuk development gunakan base URL development yang eksplisit. Jangan pernah memasukkan secret ke variabel `VITE_`, karena nilai tersebut dapat masuk ke bundle client.

## 10. API contract discovery

Hermes wajib membuat daftar endpoint aktual berdasarkan source code/API yang tersedia:

| Domain function | Endpoint aktual | HTTP method | Auth | Status |
|---|---|---|---|---|
| Login | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Refresh session | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Current cashier/profile | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Branch assignment | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Product list/search | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Categories/variants | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Create order | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Create/confirm payment | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Transaction detail/history | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Receipt data | Temukan dari source | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Cash confirmation scan | Temukan dari source jika tersedia | Temukan | Sesuai implementasi | PASS/NOT FOUND |
| Shift operations | Temukan dari source jika tersedia | Temukan | Sesuai implementasi | PASS/NOT FOUND |

Jangan membuat nama endpoint fiktif. Jika endpoint penting belum tersedia:

1. Catat gap-nya.
2. Telusuri apakah ada service/action web yang bisa dipakai kembali melalui API layer.
3. Rancang endpoint minimal sesuai pola project.
4. Jaga validasi dan perilaku web yang ada.
5. Sertakan file backend yang perlu diubah dan alasan.
6. Buat test kontrak API.

---

# BAGIAN IV — FITUR DAN ALUR PENGGUNA

## 11. Pengguna dan akses

Aplikasi hanya untuk user kasir.

Saat login, backend harus menentukan:

- user identity.
- tenant yang aktif.
- branch/store yang ditugaskan.
- role.
- permissions.
- status akun dan lisensi sesuai aturan platform.

Jangan mempercayai tenant ID, branch ID, role, atau permission yang dikirim client tanpa validasi backend.

Jika akun memiliki beberapa cabang, tampilkan pilihan hanya untuk cabang yang memang boleh diakses. Jika hanya satu, pilih otomatis sesuai keputusan backend.

Jika akun owner/admin membuka aplikasi desktop, jangan otomatis memberi akses admin. Tampilkan keterangan bahwa aplikasi ini khusus kasir atau izinkan hanya jika role/permission kasir memang diberikan secara eksplisit oleh sistem yang ada.

## 12. Layar dan modul aplikasi

### 12.1 Login

- Form login mengikuti mekanisme autentikasi web yang ada.
- Validasi input.
- Loading state dan error yang mudah dipahami.
- Session tersimpan secara aman.
- Logout menghapus session lokal.
- Refresh session sesuai kontrak backend.
- Jangan menyimpan password dalam plaintext.

### 12.2 Pemilihan toko/cabang

- Tampilkan toko/cabang yang diotorisasi.
- Tampilkan nama cabang dan identitas ringkas.
- Jangan tampilkan data cabang tenant lain.
- Simpan pilihan aktif dengan aman dan validasi ulang ke backend.

### 12.3 Layar kasir utama

Layout desktop yang disarankan:

- Header: logo OMZETARA, nama toko/cabang, kasir aktif, status koneksi.
- Area kiri/tengah: pencarian produk, kategori, daftar produk.
- Area kanan: keranjang, jumlah item, subtotal, diskon/pajak jika diizinkan, total.
- Footer/toolbar: aksi pembayaran dan fungsi kasir.

Fitur:
- Cari produk berdasarkan nama/kode/barcode jika API mendukung.
- Filter kategori.
- Tambahkan produk ke keranjang.
- Ubah jumlah.
- Pilih varian/modifier jika tersedia di web.
- Hapus item.
- Tambahkan catatan item/pesanan jika diizinkan.
- Tampilkan stok sesuai data server.
- Tampilkan harga sesuai cabang dan aturan pricing server.
- Cegah jumlah melebihi aturan stok jika backend menerapkan batas tersebut.

Semua perhitungan final harus diverifikasi backend. Total dari client tidak boleh menjadi sumber kebenaran untuk settlement.

### 12.4 Keranjang dan checkout

- Tampilkan ringkasan item.
- Subtotal.
- Diskon hanya jika role/permission kasir dan konfigurasi toko mengizinkan.
- Pajak/service charge mengikuti aturan existing.
- Catatan pesanan jika tersedia.
- Identitas pelanggan jika memang diwajibkan oleh konfigurasi web.
- Tampilkan total final dari backend sebelum pembayaran.
- Cegah double submit.
- Gunakan idempotency key sesuai pola API existing.

Jangan menyalin business rules dari UI jika sudah ada fungsi backend. Backend tetap sumber kebenaran.

### 12.5 Metode pembayaran

Tampilkan hanya metode pembayaran yang backend nyatakan aktif untuk tenant/cabang tersebut.

Dukung metode yang memang tersedia di POS web saat ini, misalnya:

- Tunai.
- QRIS MPM melalui alur backend yang sudah ada.
- Metode lain hanya jika ditemukan dan diaktifkan di sistem saat ini.

Ketentuan:

- Jangan implementasi BinderPay secara langsung di desktop.
- Desktop tidak boleh menyimpan BinderPay private key.
- QRIS MPM harus dibuat oleh backend OMZETARA yang sudah ada.
- Jangan mengirim request langsung dari desktop ke BinderPay.
- Jangan mengubah signature, callback, atau alur QRIS MPM yang sudah benar.
- QRIS CPM tidak boleh dianggap sebagai QR konfirmasi tunai.
- Scanner khusus konfirmasi tunai hanya boleh menerima token konfirmasi pembayaran cash, bukan QRIS MPM/CPM.
- Ikuti status payment yang dikembalikan backend; jangan menandai lunas hanya karena client menampilkan layar sukses.

### 12.6 Pembayaran tunai

- Kasir memilih tunai.
- Tampilkan total yang harus dibayar.
- Input nominal uang diterima.
- Hitung kembalian berdasarkan total server dan nominal uang diterima.
- Kasir mengonfirmasi uang fisik diterima.
- Backend melakukan konfirmasi dan settlement sesuai alur existing.
- Cetak struk setelah backend mengembalikan status berhasil.

Jika web telah menyediakan QR konfirmasi tunai untuk self-order:

- Gunakan API/flow konfirmasi yang sama.
- Tampilkan scanner khusus konfirmasi cash.
- Jangan membuat mekanisme yang dapat menandai QRIS sebagai pembayaran tunai.
- Jangan menyamakan QR token konfirmasi tunai dengan QR pembayaran QRIS.

### 12.7 QRIS

- Panggil endpoint backend OMZETARA yang sudah digunakan POS web.
- Tampilkan QR Content/QR image yang diberikan backend.
- Tampilkan nominal, status menunggu, dan masa berlaku.
- Refresh status melalui endpoint/query/realtime yang memang tersedia.
- Jangan menampilkan status lunas berdasarkan timer atau hasil scan client.
- Jika QR expired, ikuti mekanisme generate ulang existing.
- Jangan memodifikasi BinderPay provider implementation.

### 12.8 Transaksi selesai

Tampilkan:
- Nomor transaksi/order.
- Nama toko/cabang.
- Item dan jumlah.
- Subtotal dan komponen biaya.
- Metode pembayaran.
- Total.
- Jumlah tunai diterima dan kembalian jika metode cash.
- Status pembayaran.
- Waktu transaksi.

Sediakan aksi:
- Cetak struk.
- Cetak ulang sesuai permission dan aturan web.
- Transaksi baru.
- Kembali ke kasir.

### 12.9 Riwayat transaksi kasir

Tampilkan transaksi yang boleh dilihat kasir berdasarkan tenant, cabang, dan permission.

Filter jika API mendukung:
- Hari ini.
- Rentang tanggal.
- Status.
- Metode pembayaran.
- Nomor transaksi.

Jangan membuat dashboard laporan owner/admin. Riwayat kasir hanya untuk kebutuhan menemukan transaksi dan mencetak ulang struk jika diizinkan.

### 12.10 Shift kasir

Periksa terlebih dahulu apakah POS web sudah memiliki fitur shift.

Jika tersedia, integrasikan alur yang sama, termasuk:
- Buka shift.
- Modal awal jika berlaku.
- Status shift.
- Ringkasan kas shift.
- Tutup shift.
- Perhitungan kas akhir.

Jika web tidak memiliki fitur shift, jangan membuat sistem shift terpisah secara sepihak.

---

# BAGIAN V — HARDWARE DESKTOP

## 13. Printer struk

Aplikasi perlu dirancang agar dapat menggunakan printer kasir desktop.

Prioritas:

1. Print dialog sistem sebagai baseline yang kompatibel.
2. Dukungan layout struk thermal 58 mm dan 80 mm.
3. Simpan pengaturan printer yang dipilih secara lokal.
4. Preview struk sebelum cetak bila diperlukan.
5. Tangani printer offline, kertas habis, atau printer tidak ditemukan jika API OS memungkinkan.
6. Cetak ulang dengan otorisasi dan catatan jika sistem web mewajibkan.

Raw ESC/POS dan direct printer access hanya boleh diimplementasikan setelah memeriksa kebutuhan perangkat dan plugin yang kompatibel. Jangan mengeksekusi perintah perangkat yang tidak didukung.

Cash drawer:
- Jadikan fitur opsional.
- Gunakan hanya bila printer/perangkat mendukung.
- Jangan membuka cash drawer otomatis sebelum konfirmasi transaksi berhasil.

## 14. Barcode scanner

Prioritaskan kompatibilitas dengan USB barcode scanner mode keyboard-wedge jika perangkat mengirim input seperti keyboard.

- Fokus input barcode tidak boleh mengganggu form lain.
- Cegah barcode masuk ke field catatan atau input nominal tanpa sengaja.
- Debounce/scan buffering sesuai perilaku scanner.
- Jika barcode tidak ditemukan, tampilkan pesan yang jelas.
- Jangan mengubah data produk.

## 15. Kamera dan scanner QR

Jika scanner kamera diperlukan untuk QR konfirmasi tunai:

- Minta permission kamera hanya ketika kasir membuka scanner.
- Gunakan kamera belakang jika perangkat menyediakan pilihan tersebut.
- Sediakan pemilihan kamera jika tersedia.
- Hentikan stream kamera ketika scanner ditutup.
- Tangani kamera tidak ditemukan, permission denied, dan device busy.
- Scanner hanya menerima token konfirmasi tunai sesuai API.
- Tolak QRIS MPM, QRIS CPM, URL umum, dan QR lain yang bukan token cash confirmation.

---

# BAGIAN VI — OFFLINE, SYNC, DAN RELIABILITY

## 16. Koneksi internet

Aplikasi desktop bergantung pada backend. Implementasikan status koneksi yang jelas:

- Online.
- Menghubungkan.
- Koneksi terganggu.
- Server tidak tersedia.

Jangan menganggap request gagal berarti transaksi gagal dibuat. Gunakan idempotency dan reconciliation API jika tersedia untuk mencegah transaksi ganda.

## 17. Offline behavior

Jangan mengklaim pembayaran sukses ketika perangkat offline.

Perilaku minimum:

- Produk/keranjang yang sudah terbuka boleh dipertahankan sementara untuk pemulihan UI.
- Simpan draft lokal secara aman hanya jika benar-benar diperlukan.
- Saat offline, nonaktifkan aksi yang membutuhkan konfirmasi backend atau tampilkan dengan jelas bahwa transaksi belum terkirim.
- Jangan mengubah payment menjadi paid secara lokal.
- Jangan mengirim ulang transaksi otomatis tanpa idempotency key dan pemeriksaan status ke backend.
- Jika sistem web sudah memiliki mekanisme offline queue, audit dan gunakan mekanisme tersebut hanya jika aman untuk desktop.
- Jangan menciptakan sistem offline order kedua yang berbeda dari web.

## 18. Synchronization

- Produk, kategori, harga, stok, permission, dan konfigurasi kasir harus berasal dari API.
- Refresh data sesuai pola cache/revalidation yang tersedia.
- Jangan mengasumsikan stok lokal selalu terbaru.
- Tampilkan indikator data terakhir diperbarui jika cache digunakan.
- Saat server mengembalikan perubahan harga/stok, minta kasir meninjau keranjang sebelum melanjutkan.
- Hindari race condition antara dua terminal kasir.

---

# BAGIAN VII — SECURITY

## 19. Authentication dan session security

- Gunakan authentication flow OMZETARA yang sudah ada.
- Gunakan access/refresh token sesuai kontrak API existing.
- Simpan kredensial/token melalui mekanisme secure storage OS yang kompatibel dengan Tauri dan platform target.
- Jangan menyimpan password plaintext.
- Jangan menyimpan token jangka panjang di localStorage biasa.
- Logout harus mencabut/mengakhiri session melalui API jika tersedia dan menghapus data lokal.
- Tangani token expired dan refresh failure.
- Jangan menanamkan service-role key atau server secret ke binary desktop.

## 20. Authorization dan tenant isolation

- Backend wajib memverifikasi user, role, tenant, branch, dan permission pada setiap operasi sensitif.
- Jangan mempercayai nilai tenant/branch dari UI.
- Jangan mengandalkan route guard client sebagai satu-satunya keamanan.
- Kasir hanya boleh mengakses data yang diizinkan.
- Jangan tampilkan data merchant atau cabang lain.
- Semua operasi pembayaran harus melalui backend.

## 21. Tauri security

- Terapkan CSP yang ketat.
- Batasi Tauri capabilities hanya pada fitur yang dibutuhkan.
- Jangan mengaktifkan shell, filesystem, atau plugin akses luas tanpa alasan.
- Validasi semua input command Rust.
- Jangan membuat command native yang menerima arbitrary command string.
- Audit dependency/plugin dan versinya.
- Jangan mematikan signature/permission checks untuk memudahkan development.

---

# BAGIAN VIII — UI DAN BRAND OMZETARA

## 22. Visual direction

Ikuti identitas OMZETARA yang sudah digunakan website:

- Deep Navy: `#142E50` atau token warna resmi terbaru jika ditemukan di source web.
- Electric/Brand Blue: `#316BFF` atau token warna resmi terbaru jika ditemukan di source web.
- Cloud White: `#F6F8FB`.
- Ink Black: `#171C24`.
- Success: `#16A67A`.
- Warning: `#E5A23B`.
- Error: `#DE5353`.

**Prioritas:** baca design tokens, font, logo, icon set, spacing, border, dan komponen dari website aktual. Jika warna/token aktual sudah berubah, gunakan token aktual dan catat perbedaannya. Jangan membuat brand system baru.

Arah tampilan:
- Clean, modern, minimal, dan profesional.
- Layout kasir cepat dibaca.
- Tombol utama besar dan mudah disentuh.
- Kontras teks jelas.
- Tidak menggunakan emoji sebagai ikon.
- Gunakan icon set yang sudah digunakan web jika cocok.
- Jangan membuat gradient berlebihan.
- Jangan menambahkan animasi yang mengganggu transaksi.

## 23. Layout desktop

Rancangan layar kasir:

- Sidebar ringkas untuk Kasir, Transaksi, Scanner Tunai (jika tersedia), dan Pengaturan Perangkat lokal.
- Area produk yang lebih luas.
- Panel keranjang yang selalu terlihat.
- Header dengan tenant/cabang dan status kasir.
- Payment modal yang jelas dan fokus.

Jangan tampilkan menu admin yang tidak dibutuhkan kasir.

## 24. Responsive/touchscreen

- Target layar desktop 1366×768 dan 1920×1080.
- Tetap nyaman pada 1024×768 dan tablet landscape.
- Gunakan target sentuh yang memadai.
- Hindari hover-only interactions.
- Layout tidak boleh terpotong atau horizontal overflow.
- Keyboard shortcuts boleh tersedia, tetapi tidak boleh menjadi satu-satunya cara penggunaan.

---

# BAGIAN IX — TESTING DAN QUALITY CONTROL

## 25. Unit dan integration test

Buat test sesuai implementasi aktual.

Auth:
- Login valid/invalid.
- Session refresh.
- Logout.
- User non-kasir ditolak.
- User tanpa branch assignment ditolak sesuai kebijakan backend.
- Expired token.

POS:
- Produk berhasil dimuat.
- Produk tidak ditemukan.
- Barcode valid/tidak valid.
- Tambah/hapus item.
- Perubahan quantity.
- Harga dan total diverifikasi backend.
- Diskon sesuai permission.
- Double submit dicegah.

Payment:
- Cash flow mengikuti API existing.
- QRIS flow menggunakan backend existing.
- QRIS CPM tidak diproses oleh scanner tunai.
- Cash confirmation token divalidasi backend jika fitur tersebut tersedia.
- Payment status tidak bisa dipalsukan client.
- Duplicate payment request ditangani.
- Network failure tidak menandai transaksi paid.

Hardware:
- Printer tersedia/tidak tersedia.
- Print dialog.
- Printer 58/80 mm jika perangkat test tersedia.
- Barcode keyboard-wedge.
- Camera permission dan scanner jika diimplementasikan.

Multi-tenant:
- Kasir tenant A tidak dapat melihat order tenant B.
- Kasir cabang A tidak dapat mengubah transaksi cabang B tanpa permission.
- Manipulasi ID oleh client ditolak backend.

## 26. Regression test wajib

Pastikan website tidak rusak:

- Landing page tetap berjalan.
- POS web tetap berjalan.
- Storefront tetap berjalan.
- API desktop/tablet tetap berjalan.
- Login web tidak berubah.
- QRIS MPM BinderPay tetap berjalan.
- Webhook BinderPay tetap berjalan.
- QRIS CPM existing tidak berubah.
- Cash payment web tetap berjalan.
- Database dan laporan existing tetap konsisten.

Jangan mengubah fungsi payment gateway hanya untuk menyesuaikan aplikasi desktop.

## 27. Build dan lint

Jalankan perintah sesuai package manager dan scripts aktual di subproject desktop.

Minimal:

- dependency install.
- typecheck.
- lint.
- unit tests.
- frontend production build.
- Tauri development run.
- Windows installer/build jika toolchain tersedia.

Jangan mengklaim build Windows berhasil jika belum benar-benar dijalankan.

---

# BAGIAN X — IMPLEMENTATION PLAN

## 28. Fase kerja

### PHASE 0 — Repository reconnaissance

- Periksa Git status.
- Periksa struktur project.
- Audit POS web.
- Audit API desktop/tablet.
- Audit role/permission.
- Audit metode pembayaran.
- Audit design tokens.
- Audit toolchain Tauri/Rust.
- Buat API contract map.

Output: laporan singkat temuan dan gap sebelum coding.

### PHASE 1 — Desktop foundation

- Buat project desktop terisolasi dalam `aplikasi/dekstop/`.
- Setup Tauri 2 + React + TypeScript + Vite jika sesuai hasil audit.
- Setup routing, theme, API client, secure session storage, error boundary, logger aman.
- Buat login dan session flow.

### PHASE 2 — Cashier POS

- Branch context.
- Product catalog/search.
- Cart.
- Checkout.
- Payment method dari API.
- Transaction result.
- Receipt.

### PHASE 3 — Perangkat kasir

- Print dialog dan receipt layout.
- Barcode scanner keyboard-wedge.
- Camera scanner hanya jika dibutuhkan untuk cash confirmation dan API mendukung.
- Pengaturan perangkat lokal.

### PHASE 4 — Reliability

- Network handling.
- Idempotency.
- Sync behavior.
- Draft recovery bila aman.
- Permission/tenant validation.

### PHASE 5 — Quality Control

- Unit/integration tests.
- Regression tests web.
- Typecheck/lint/build.
- Security review.
- Windows packaging jika tersedia.
- Dokumentasi instalasi dan penggunaan kasir.

---

# BAGIAN XI — ACCEPTANCE CRITERIA

## 29. Aplikasi dianggap memenuhi tahap awal jika

1. Source desktop seluruhnya berada di `aplikasi/dekstop/`.
2. Project desktop tidak merusak build Next.js root.
3. Aplikasi dapat dijalankan dalam development.
4. Kasir dapat login menggunakan auth backend yang valid.
5. User non-kasir tidak dapat menggunakan fungsi kasir tanpa permission.
6. Tenant dan cabang sesuai assignment backend.
7. Produk dapat dimuat dari API OMZETARA.
8. Kasir dapat membuat order sesuai business rules website.
9. Metode pembayaran hanya menampilkan metode yang backend aktifkan.
10. Pembayaran QRIS menggunakan backend existing, bukan request langsung dari desktop ke BinderPay.
11. Pembayaran tunai mengikuti mekanisme settlement existing.
12. Scanner cash, jika tersedia, hanya mengonfirmasi payment cash.
13. Struk dapat dipreview dan dicetak melalui metode yang didukung.
14. Network failure tidak membuat transaksi palsu berstatus sukses.
15. Tidak ada credential server di bundle desktop.
16. Tidak ada kebocoran tenant.
17. Regression test membuktikan QRIS MPM/CPM dan POS web tidak rusak.
18. Dokumentasi build, instalasi, API dependency, dan konfigurasi tersedia.

## 30. Yang tidak boleh dianggap selesai

- UI login saja tanpa integrasi API.
- Mock product data pada build production.
- Tombol pembayaran yang tidak memanggil backend.
- Status sukses yang dibuat oleh frontend.
- QRIS yang dibuat langsung dari desktop dengan private key.
- Data tenant yang ditentukan oleh client tanpa validasi server.
- Printer disebut didukung tanpa pengujian.
- Offline mode yang menandai pembayaran lunas tanpa konfirmasi backend.
- Build yang hanya berhasil di browser tetapi belum diuji sebagai Tauri app.

---

# BAGIAN XII — INSTRUKSI EKSEKUSI HERMES

## 31. Cara kerja yang diwajibkan

Mulai dari audit repository dan API, bukan langsung membuat UI.

Urutan:

1. Baca dokumen ini sampai selesai.
2. Audit repository OMZETARA yang benar.
3. Pastikan current POS web dan API desktop/tablet dipahami.
4. Buat laporan API contract dan business-rule map.
5. Tentukan stack final berdasarkan toolchain dan dependency aktual.
6. Implementasikan semua source desktop di `aplikasi/dekstop/`.
7. Buat perubahan backend hanya jika dibutuhkan dan terisolasi.
8. Tambahkan tests.
9. Jalankan QC.
10. Laporkan perubahan dan cara menjalankan aplikasi.

## 32. Pertanyaan yang harus dijawab dari hasil audit

- Endpoint API mana yang benar-benar tersedia pada `api.omzetara.biz.id`?
- Bagaimana autentikasi desktop seharusnya dilakukan?
- Apakah API mengembalikan tenant, branch, role, dan permission?
- Endpoint mana yang dipakai web untuk katalog produk dan order?
- Bagaimana web menghitung harga, diskon, pajak, dan total?
- Metode pembayaran apa yang aktif saat ini?
- Bagaimana alur QRIS dan cash pada web?
- Bagaimana struk dibuat dan dicetak di web?
- Apakah fitur shift tersedia?
- Apakah ada API scanner cash confirmation?
- Endpoint/API mana yang belum tersedia dan harus ditambahkan?
- Bagaimana desktop dapat menggunakan API tanpa mengakses Supabase secara langsung?

## 33. Deliverables

Wajib hasilkan:

1. Source code desktop di `aplikasi/dekstop/`.
2. `aplikasi/dekstop/README.md` berisi cara development, build, dan instalasi.
3. `.env.example` tanpa secret.
4. API contract map.
5. Daftar permission dan role yang dipakai.
6. Daftar dependency dan alasan pemilihannya.
7. Daftar file yang dibuat/diubah.
8. Automated test dan hasilnya.
9. Build status.
10. Daftar fitur yang PASS, PARTIAL, FAIL, dan NOT VERIFIED.
11. Daftar perubahan backend jika ada.
12. Petunjuk konfigurasi API base URL production/development.
13. Petunjuk build installer Windows jika toolchain tersedia.

## 34. Format laporan akhir Hermes

### Executive Summary
Jelaskan apa yang berhasil dibuat dan batasannya.

### Existing Web Integration Findings
Jelaskan sumber kebenaran flow POS web dan endpoint yang ditemukan.

### Desktop Architecture
Gambarkan arsitektur Tauri, frontend, API, dan Supabase backend.

### API Contract
Daftar endpoint aktual, method, auth, request/response type, dan status implementasi.

### Features
Login, cashier POS, product, cart, checkout, payment, receipt, hardware, dan shift jika tersedia.

### Security
Session storage, permission, tenant isolation, Tauri capabilities, dan secret handling.

### Files Changed
Daftar path dan alasan perubahan.

### Testing
Hasil test, lint, typecheck, build, dan pengujian perangkat.

### Deployment/Distribution
Cara menjalankan dev, membuat installer, dan mengatur API base URL.

### Remaining Gaps
Semua hal yang belum dapat diverifikasi atau memerlukan akses eksternal.

---

# FINAL COMMAND TO HERMES

Bangun aplikasi desktop OMZETARA yang khusus untuk kasir berdasarkan kondisi website OMZETARA yang benar-benar ada di repository ini.

Aplikasi desktop wajib berada di:

```text
aplikasi/dekstop/*
```

Gunakan `https://api.omzetara.biz.id` sebagai target integrasi desktop setelah endpoint aktual dan routing-nya diverifikasi.

Jangan membuat ulang backend POS, jangan mengakses Supabase langsung dari desktop, dan jangan membuat aturan pembayaran sendiri. Gunakan business rules serta API yang sama dengan POS web.

Jangan mengubah website, BinderPay, QRIS MPM, QRIS CPM, webhook, database, dan fitur yang sudah berjalan benar kecuali ada kebutuhan teknis yang terbukti dan perubahan tersebut dijelaskan secara terpisah.

Prioritaskan aplikasi kasir yang stabil, cepat, aman, mudah digunakan dengan mouse/keyboard/touchscreen, dan mampu menggunakan printer serta barcode scanner yang kompatibel.

Jangan berhenti setelah membuat mockup. Implementasikan alur nyata menggunakan API OMZETARA, lakukan pengujian, dan laporkan seluruh gap secara jujur.

**Mulai dengan PHASE 0 — Repository reconnaissance. Setelah API contract, business rules, dan arsitektur terverifikasi, lanjutkan implementasi bertahap tanpa menunggu konfirmasi untuk keputusan teknis rutin yang aman. Jangan melakukan deployment production otomatis.**
