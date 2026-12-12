# OMZETARA Platform API

Backend API terpusat OMZETARA: Fastify + TypeScript + Supabase PostgreSQL. API ini untuk POS Web/Desktop/Tablet, Customer Display, Storefront, integrasi pembayaran, dan layanan internal platform.

## Menjalankan

```bash
npm --prefix apps/api run dev
npm --prefix apps/api run typecheck
npm --prefix apps/api run test
npm --prefix apps/api run build
```

Konfigurasi dibaca dari environment variable (lihat `.env.example` di root repo). Wajib: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, dan `WEBHOOK_SIGNATURE_SECRET` untuk webhook. Service role hanya dipakai di server; jangan pernah mengirimkannya ke client.

## Autentikasi & otorisasi

Dua cara autentikasi:

- `Authorization: Bearer <Supabase JWT>` untuk pengguna.
- `X-Api-Key: <credential>` untuk aplikasi/POS.

Untuk request tenant, kirim `X-Tenant-Id`. Untuk operasi yang butuh cabang, kirim `X-Branch-Id`. Header ini hanya pemilihan scope; backend tetap memvalidasi membership/permission dan branch assignment di database.

- Pengguna `tenant_admin` mendapat permission tenant penuh.
- Kasir dibatasi permission kasir dan hanya cabang yang ditugaskan di `staff_profiles`.
- Platform super admin memakai permission `platform.api.*` dan tidak lewat scope tenant.
- API key dibatasi `scopes` dan `allowed_tenant_ids`. Kredensial disimpan sebagai hash SHA-256; nilai asli hanya dikembalikan sekali saat dibuat/rotated.

Permission tenant yang dipakai antara lain: `tenants:*`, `branches:*`, `products:*`, `inventory:*`, `orders:*`, `transactions:*`, `payments:*`, `devices:*`, `customer_displays:*`, `settings:*`.

## Endpoints utama

- `GET /health`, `/health/live`, `/health/ready`
- `GET /v1/auth/session`, `GET /v1/auth/permissions`, `GET/POST /v1/auth/devices`, `POST /v1/auth/logout`
- `GET /v1/tenants/me`, `GET/PATCH /v1/tenants/me/settings`
- `GET/POST /v1/branches`, `GET/PATCH /v1/branches/:id`
- `GET/POST /v1/products`, `GET /v1/products/:id`, `GET /v1/categories`
- `GET /v1/inventory`, `GET /v1/inventory/movements`, `POST /v1/inventory/adjustments`
- `POST /v1/orders`, `GET /v1/orders`, `GET /v1/orders/:id`, `POST /v1/orders/:id/cancel`
- `GET /v1/transactions`, `GET /v1/transactions/:id`, `POST /v1/transactions/:id/refund`
- `GET /v1/payments/:id/status`, `POST /v1/payments/qris`
- `POST /v1/devices/register`, `GET /v1/devices`, `POST /v1/devices/:id/revoke`
- Customer Display pairing: `POST /v1/customer-displays/pairing-requests`, `/approve`, `/reconnect`, `DELETE /v1/customer-displays/:id/revoke`
- Webhook: `POST /v1/webhooks/payments/:provider`
- Super admin: `/v1/admin/api/overview`, `/logs`, `/applications`, `/credentials`, `/rate-limits`, `/docs`, `/integrations`

Format response sukses:

```json
{
  "success": true,
  "data": {},
  "meta": { "request_id": "...", "timestamp": "..." }
}
```

Format error juga memakai `success: false`, `error.code`, `error.message`, dan `meta`. Detail internal/database tidak dikirim ke client.

## Webhook

Webhook pembayaran memakai HMAC-SHA256 atas `{timestamp}.{rawBody}` dengan header `X-Signature` dan `X-Timestamp`. Timestamp harus berada dalam toleransi `WEBHOOK_TOLERANCE_SECONDS` (default 300 detik). Payload di-redact sebelum disimpan, dan event unik per `(provider, provider_event_id)`. Duplicate webhook tidak memproses ulang pembayaran.

Adapter QRIS belum diimplementasikan. Jika provider belum dikonfigurasi, endpoint mengembalikan 503; jika kredensial ada tetapi adapter belum siap, endpoint mengembalikan 501. API tidak pernah menganggap pembayaran berhasil tanpa respons/verifikasi provider.

## Perhatian pengembangan

- Test memakai `FakeSupabase` dan token JWT test, bukan Supabase production. Integrasi e2e ke database test tetap perlu dijalankan di lingkungan testing.
- Outbound webhook/retry, QRIS provider adapter, dan beberapa fitur manajemen kredensial yang butuh UI belum termasuk dalam cakupan ini.
- Jangan menonaktifkan RLS atau memakai service role di client.
- Sensitive data di-log: `authorization`, `x-api-key`, cookie, device token, dan API secret diredact.
