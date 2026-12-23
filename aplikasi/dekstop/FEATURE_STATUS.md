# Feature Status — OMZETARA Kasir Desktop

Dibuat: 2026-12-14. Acuan: `OMZETARA_DESKTOP_HERMES_BLUEPRINT.md`.

## PASS

- Login email/password, session, refresh, logout dengan secure storage Tauri/keyring.
- Penolakan akun non-kasir / tanpa `orders:write` dengan pesan jelas.
- Pemilihan toko jika akun punya banyak akses; cabang dari backend (`/v1/cashier/me`).
- Katalog produk + kategori dari API, pencarian client, status stok/tersedia.
- Keranjang: tambah, kurangi, hapus, batas 99, batas stok, subtotal klien.
- Checkout tunai dua tahap: create order `unpaid` (total backend), lalu `pay-cash` ke
  `settle_order_payment`; struk hanya setelah order terbayar.
- Idempotency order dan payment, guard double submit, retry network/5xx dengan kunci sama.
- Struk dengan item, subtotal/diskon/pajak/service/total, metode, tunai/kembalian dari metadata,
  status, tombol cetak (`window.print`).
- Riwayat transaksi kasir cabang aktif, detail/struk, dan aksi **Lunasi** untuk order
  yang masih unpaid.
- Deteksi respons bukan JSON (`API_NOT_JSON`) dan network/timeout tanpa status lunas palsu.
- Scanner keyboard-wedge dasar (buffer, Enter, minimun 4 karakter), diabaikan di input/form.
- UI desktop responsif, tombol sentuh, empty/loading/error states.
- Frontend: `tsc --noEmit` PASS, 18 unit test PASS, `vite build` PASS.
- API: 16 test PASS (termasuk `/v1/cashier/me` dan `pay-cash`).

## PARTIAL

- Scanner hanya cocokkan kode terhadap produk yang sudah dimuat; tidak ada fallback query API
  per kode. Barcode/SKU belum pasti karena schema `products` belum punya kolom tersebut.
- Modifier/varian tidak dimasukkan ke keranjang; endpoint detail `/v1/products/:id` tersedia
  tapi UI belum memakainya.
- Cetak memakai dialog print browser/window.print, bukan driver thermal 58/80 mm atau ESC/POS.
- Scanner kamera tidak diimplementasikan (tidak diperlukan untuk alur tunai).
- Shift kasir tidak diimplementasikan karena belum diverifikasi sebagai fitur web.
- Offline: UI menangani error, tetapi tidak ada draft/queue order offline khusus desktop.

## NOT IMPLEMENTED / NOT VERIFIED

- Build Tauri native/NSIS: gagal di mesin ini karena `dlltool`/linker MinGW tidak ada dan tidak
  ada MSVC `cl.exe`. Frontend build PASS, tetapi paket installer belum dibuat/dijalankan.
- QRIS/BinderPay: adapter `/v1/payments/qris` masih `501`; desktop tidak menampilkan QRIS sebagai
  pembayaran yang berhasil. Ini bukan bug client, tetapi gap backend/adapter.
- Printer thermal, cash drawer, hardware scanner fisik, kamera.
- Deployment production API (`api.omzetara.biz.id`) dan verifikasi dari internet.
- Aksesibilitas screen reader penuh, lokalisasi lebih dari bahasa Indonesia.
- Manajemen device/local settings selain token.

## Yang perlu dilakukan berikutnya (prioritas)

1. Pastikan API production ter-deploy dengan endpoint baru `/v1/cashier/me` dan
   `POST /v1/orders/:id/pay-cash`, lalu uji dari klien desktop.
2. Perluas toolchain Rust/linker, lalu jalankan `npm run tauri build` dan uji installer Windows.
3. Jika barcode fisik wajib: buat migration kolom `sku`/`barcode` (nullable/unique per tenant) +
   filter API; uji scanner.
4. Jika QRIS wajib: selesaikan adapter QRIS/BinderPay yang disetujui, jangan mengimplementasi
   di client desktop.
5. Tambah printer thermal/ESC/POS dan shift bila web memang menyediakan fitur tersebut.

## Bukti

- `npm run typecheck` → exit 0.
- `npm test` → 6 file/18 test passed.
- `npm run build` → Vite build exit 0 (`dist/index.html`, JS 252.81 kB).
- `apps/api` test → 16/16 passed.
- `cargo check` → FAILED: `dlltool.exe` not found (toolchain linker), kode desktop belum bisa
  diklaim build native.