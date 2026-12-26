# OMZETARA Kasir Desktop

Aplikasi desktop khusus kasir OMZETARA dengan **Tauri 2 + React + TypeScript + Vite**.
Aplikasi ini client tambahan untuk POS web OMZETARA yang sama: tidak membuat aturan transaksi,
tidak mengakses Supabase langsung, dan tidak menyimpan secret server.

Tagline: **Urusan jualan, beres.**

## Status pengembangan

| Area | Status |
|---|---|
| Frontend typecheck, unit test, production build | PASS |
| API: login/refresh, cashier context, produk, order, pay-cash | PASS (16 test API) |
| Alur kasir tunai dua tahap (order unpaid -> settle cash) | PASS pada unit/integration API |
| Installer Windows x64 | NSIS dengan WebView2Loader.dll dan pintasan Start Menu |
| QRIS aplikasi | Aktifkan per cabang sesuai [panduan](../../docs/QRIS_DESKTOP.md) |
| Modifier/varian, kamera, printer thermal ESC/POS, shift | **NOT IMPLEMENTED / NOT VERIFIED** |

Lihat `FEATURE_STATUS.md` untuk rinci.

## Prasyarat

- Windows 10/11 64-bit.
- Node.js 20+ (dipakai Node 24) dan npm.
- Rust + Cargo dengan linker yang benar (MSVC atau MinGW).
- WebView2 di Windows (biasanya sudah terpasang).
- Untuk build Tauri: toolchain C/C++ linker. Di mesin ini, `cargo check` gagal karena target
  `x86_64-pc-windows-gnu` tidak memiliki `dlltool`/MinGW linker dan tidak ada MSVC `cl.exe`.
  Perluas toolchain sebelum `npm run tauri build`.

## Development

```bat
cd aplikasi\dekstop
npm install
npm run dev
```

Buka `http://localhost:1420`.

Base URL API default: `https://api.omzetara.biz.id`.
Untuk development, set `.env` (lihat `.env.example`), lalu restart `npm run dev`:

```bat
set VITE_OMZETARA_API_BASE_URL=http://localhost:3001
```

`VITE_OMZETARA_API_BASE_URL` adalah URL publik API. Jangan simpan Supabase service role,
BinderPay private key, atau secret server di desktop. Nilai `VITE_` masuk ke bundle frontend.

## Build frontend

```bat
npm run typecheck
npm test
npm run build
```

`npm run build` menghasilkan `dist/` untuk Tauri. Build frontend PASS di mesin ini.

## Instalasi Windows x64

Buka `/download` atau menu **Desktop & tablet** di dashboard. Tutup kasir yang sedang berjalan, jalankan `OMZETARA-Kasir-Setup-x64.exe` dan ikuti petunjuk. Instalasi berlaku untuk akun Windows saat ini. WebView2Loader.dll ikut dipasang. Jika WebView2 Runtime belum ada, pemasang memerlukan internet untuk mengunduhnya. Buka aplikasi melalui Start Menu atau pilih pintasan Desktop saat pemasangan.

## Rilis installer

Dari folder `aplikasi/dekstop` pada Windows x64 dengan toolchain Tauri, jalankan `npm ci`, lalu `npm run release:windows`. Skrip mengambil hasil NSIS dari target Cargo dan memperbarui installer di `public/downloads` serta metadata di `src/lib/windows-release.json`. Sertakan keduanya dalam deployment web yang sama. Jalankan tes dari root sebelum publikasi.

## Alur kasir tunai

1. Kasir login; aplikasi memakai `/v1/auth/login`, lalu `/v1/auth/session`, lalu `/v1/cashier/me`.
2. Kasir memilih produk; keranjang hanya klien. Harga akhir tetap dari backend.
3. Ketuk **Bayar tunai**. Aplikasi membuat order dengan `payment_method: "unpaid"` dan kunci
   idempotency, lalu menampilkan **total backend**.
4. Kasir memasukkan uang diterima. Aplikasi memanggil `/v1/orders/:id/pay-cash` dengan kunci
   idempotency pembayaran terpisah. Backend memanggil `settle_order_payment`.
5. Jika berhasil, struk ditampilkan. Gagal jaringan tidak membuat status lunas palsu; pesanan
   tetap dapat dilunasi ulang dengan kunci yang sama. Pesanan yang sudah dibuat juga bisa
   dilunasi dari halaman Riwayat lewat tombol **Lunasi**.

QRIS tidak ditampilkan sebagai opsi yang berhasil karena endpoint QRIS pada adapter API belum
mengembalikan QR/status. Jangan membuat QR atau menandai lunas dari client.

## Keamanan

- Token access/refresh disimpan lewat command Tauri `secret_set/get/delete` (keyring; Windows
  Credential Manager), bukan localStorage. Di luar Tauri (browser/test) memakai store memory.
- Password tidak disimpan. Logout menghapus token lokal.
- Tenant/branch dikirim sebagai header, tetapi tetap divalidasi backend dan dibatasi pada
  assignment kasir.
- CSP Tauri ketat; tanpa plugin shell/filesystem. Capability hanya `core:default`.
- Scanner keyboard-wedge dibaca di level window, diabaikan saat cursor di input/form.

## API base URL produksi

Pastikan `https://api.omzetara.biz.id` menjalankan backend/update API dan merespons JSON untuk:

- `/v1/auth/login`
- `/v1/auth/refresh`
- `/v1/auth/session`
- `/v1/cashier/me`
- `/v1/products`, `/v1/categories`
- `/v1/orders`, `/v1/orders/:id`, `/v1/orders/:id/pay-cash`

Jika host merespons HTML/404, aplikasi akan menampilkan `API_NOT_JSON` alih-alih menganggap
sukses. Periksa routing Vercel/DNS dan deploy API sebelum membubuhkan installer.

## Uji

```bat
npm test
```

18 test frontend: client API (non-JSON, envelope, headers, error), cart, checkout/idempotency,
scanner buffer, permission kasir, dan body `payCash`.

## File utama

- `src/App.tsx` — alur login/pemilihan toko/kasir/transaksi/struk/riwayat.
- `src/lib/api/client.ts` — fetch terpusat, deteksi respons bukan JSON, error mapping.
- `src/lib/api/api.ts` — endpoint POS.
- `src/lib/pos/checkout.ts` — payload order unpaid, kunci idempotency, validasi uang/kembalian.
- `src/lib/pos/cart.ts` — keranjang dan batas stok.
- `src/lib/pos/scanner.ts` — buffer keyboard-wedge.
- `src/lib/storage/tokens.ts` — token store Tauri/memory.
- `src-tauri/src/commands.rs` — secure storage via keyring.
- `src-tauri/tauri.conf.json` — CSP, window, icon, bundle NSIS.