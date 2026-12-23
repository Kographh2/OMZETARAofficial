# API Contract — OMZETARA Desktop Kasir

Base URL produksi: `https://api.omzetara.biz.id`
Base URL development: `http://localhost:3001` (sesuaikan dengan port backend).

Semua request/respons JSON. Autentikasi: `Authorization: Bearer <access_token>`.
Saat akses tenant/cabang: `X-Tenant-Id: <tenant_id>` dan bila perlu `X-Branch-Id: <branch_id>`.
Kunci idempotency: header `Idempotency-Key` (dan body `idempotency_key` untuk order/payment).

Format sukses umumnya:

```json
{ "success": true, "data": { } }
```

Format gagal:

```json
{ "success": false, "error": { "code": "...", "message": "..." }, "meta": { } }
```

Jika respons bukan JSON (misalnya HTML 404 dari Vercel), desktop memblokir dengan `API_NOT_JSON`
dan tidak menganggap transaksi sukses.

## Endpoint yang dipakai desktop

| Fungsi | Method | Path | Auth | Catatan |
|---|---|---|---|---|
| Login | POST | `/v1/auth/login` | Publik | Body `{email,password}`; balik access/refresh token |
| Refresh | POST | `/v1/auth/refresh` | Publik | Body `{refresh_token}` |
| Session | GET | `/v1/auth/session` | Bearer | Daftar akses tenant/role/permission |
| Kasir/context | GET | `/v1/cashier/me` | Bearer + tenant | Hanya role cashier; balik tenant/branch/permissions |
| Produk | GET | `/v1/products` | Bearer + tenant | Query `q`, `category_id`, `available=false` |
| Kategori | GET | `/v1/categories` | Bearer + tenant | - |
| Buat order (draft/unpaid) | POST | `/v1/orders` | Bearer + tenant + `orders:write` | `payment_method:"unpaid"`; idempotency; balik order+items+payments |
| Bayar tunai | POST | `/v1/orders/:id/pay-cash` | Bearer + tenant + `orders:write` | Body `{idempotency_key,cash_received_idr}`; memanggil `settle_order_payment` |
| Riwayat | GET | `/v1/orders?limit=50` | Bearer + tenant + `orders:read` | Kasir otomatis dibatasi cabangnya |
| Detail order | GET | `/v1/orders/:id` | Bearer + tenant + `orders:read` | Termasuk items/payments untuk struk |

Alur tunai:

1. `POST /v1/orders` dengan `payment_method: "unpaid"` dan `Idempotency-Key: order-key`.
2. Baca `total_idr` dari respons (backend).
3. Kasir masukkan uang diterima; `POST /v1/orders/:id/pay-cash` dengan
   `Idempotency-Key: pay-key` dan `cash_received_idr`.
4. Jika respons `paid_at`/payment `paid`, tampilkan struk. Jika gagal, jangan tandai lunas;
   ulangi pay-cash dengan pay-key yang sama setelah order id diketahui.

`cash_received_idr` disimpan di metadata payment untuk tampilan kembalian; settlement memakai
`order.total_idr` (bukan uang diterima) sebagai jumlah bayar.

## Perubahan backend yang dipakai

1. `apps/api/src/lib/auth/context.ts`: cashier mendapat `payments:write` supaya bisa memulai
   pembayaran/konfirmasi di batas izin kasir (refund tetap butuh `transactions:refund`).
2. `apps/api/src/routes/auth.ts`: `GET /v1/cashier/me` dengan `auth({ tenant: true })`, menolak
   non-cashier 403, dan membaca branch assignment dari `staff_profiles`.
3. `apps/api/src/routes/orders.ts`: `POST /v1/orders/:id/pay-cash`, scope tenant/cabang kasir,
   idempotency, dan `settle_order_payment` server-side. Order sudah berbayar mengembalikan replay
   200; order dibatalkan 409.
4. Test: `/v1/cashier/me` membaca branch kasir; `pay-cash` men-set payment paid dan order paid.

Tidak ada migration schema. QRIS tetap belum terimplementasi di adapter (`/v1/payments/qris`
mengembalikan `501 PAYMENT_ADAPTER_NOT_IMPLEMENTED`); desktop tidak memanggilnya sebagai jalur
pembayaran utama dan tidak membuat QR sendiri.

## Batasan

- Produk list tidak mengembalikan opsi/modifier; detail `/v1/products/:id` ada tapi UI belum
  memakainya.
- Tabel `products` belum punya kolom `sku`/`barcode`; pencarian scan cocokkan id/nama dan field
  bila ada. Untuk hardware barcode, tambahkan kolom/migration dan filter API terpisah.
- Tidak ada fitur shift, printer thermal ESC/POS, atau kamera di build ini.
- `/v1/payments/qris` dan integrasi BinderPay tidak diubah.