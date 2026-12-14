# OMZETARA Setup and Deployment

This application is implemented with Next.js App Router and Supabase. Online QRIS
is provided through BinderPay and remains disabled until approved credentials and
callback configuration exist.

## Prerequisites

- Node.js 20+
- An existing Supabase project with Auth, Storage, and Realtime enabled
- HTTPS for scanner camera use
- SMTP configured in Supabase Auth before inviting staff (recommended: Resend)
- A `tenant-assets` storage bucket (created by the migrations)

## 1. Environment

```powershell
Copy-Item .env.example .env.local
```

Fill at minimum:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only, never expose to the browser)
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SCANNER_URL` when the scanner lives on a separate host

For online QRIS, fill `BINDERPAY_PARTNER_ID`, `BINDERPAY_PRIVATE_KEY`, and
`BINDERPAY_PUBLIC_KEY`. BinderPay runs in sandbox unless `BINDERPAY_ENV=production`
is set explicitly. Set production only after BinderPay approves the merchant
settlement model, production credentials, and callback configuration. The current
adapter uses one deployment-level credential set and does not implement per-tenant
merchant credentials or submerchant routing. `BINDERPAY_CHANNEL_ID` defaults to
`QRIS`. Incomplete credentials keep online QRIS disabled; no mock adapter is used.

### Auth email through Resend

Supabase Auth sends signup confirmations, staff invitations, magic links, and
password recovery messages. Configure Resend as the SMTP provider in the
Supabase Dashboard; this app does not read the Resend key at runtime and must
never expose it with a `NEXT_PUBLIC_` prefix.

1. Create a Resend account and add the sending domain, for example
   `mail.omzetara.id`.
2. Add the DNS records Resend shows (SPF, DKIM, and DMARC). Wait until the
   domain is verified. Use a subdomain for transactional mail rather than the
   root marketing domain.
3. In Supabase: **Authentication → Emails → SMTP Settings**, enable custom
   SMTP and enter:
   - Host: `smtp.resend.com`
   - Port: `465` (implicit TLS) or `587` (STARTTLS)
   - Username: `resend`
   - Password: the Resend API key (create a sending-only key)
   - Sender email: `no-reply@mail.omzetara.id`
   - Sender name: `OMZETARA`
4. Send a test email from Supabase and verify SPF/DKIM alignment. Check the
   Resend activity log for bounces or suppressed recipients.
5. Set the Supabase **Site URL** and redirect allow-list to the production app:
   - Site URL: `https://app.example.com`
   - Redirect: `https://app.example.com/auth/callback`
   - Redirect: `https://app.example.com/auth/callback?next=/onboarding`
   - Redirect: `https://app.example.com/auth/callback?next=/auth/set-password`
6. Review Supabase Auth email rate limits before inviting a large staff batch.
   Resend and Supabase both enforce limits; stagger invitations if necessary.
7. Keep the Resend API key in the Supabase dashboard only. If an operational
   script later needs it, store it in a secrets manager as `RESEND_API_KEY` and
   never in client bundles or committed files.
8. Paste the OMZETARA HTML email templates from
   [`Authentication-template/`](../Authentication-template/README.md) into
   **Authentication → Emails → Templates**. The folder contains the six Supabase
   auth templates, subject suggestions, required variables, and test notes.

Auth emails are not used for broadcasts. Broadcasts are in-app notices for
tenant admins or store staff and do not send email or WhatsApp messages.

## 2. Database migrations

Apply, in order:

1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_omzetara_core.sql`
3. `supabase/migrations/0003_order_workflows.sql`
4. `supabase/migrations/0004_scanner_realtime.sql`
5. `supabase/migrations/0005_license_bonus_once.sql`
6. `supabase/migrations/0006_license_read_scope.sql`
7. `supabase/migrations/0007_tenant_admin_guards.sql`
8. `supabase/migrations/0008_platform_fee_and_fixed_tax.sql`
9. `supabase/migrations/0009_order_status_type_fix.sql`
10. `supabase/migrations/0010_binderpay_customer_display.sql`
11. `supabase/migrations/0011_broadcasts_withdrawals.sql`
12. `supabase/migrations/0012_offline_orders.sql`

Then apply `supabase/seed.sql` for initial plans and the bonus promotion. Plan
prices in the seed are editable launch hypotheses, not application constants.
`0004` adds `scanner_scan_events` to the `supabase_realtime` publication; RLS
still restricts the stream to tenant members. `0005` adds a partial unique index
that allows only one license row with `bonus_days > 0` per tenant. `0006`
restricts license billing rows to tenant admins and platform super admins.
`0007` limits tenant-admin updates to storefront fields and prevents direct API
calls from removing or demoting the last active tenant admin. `0008` adds the
fixed platform fee and tax calculations. `0009` aligns order status values.
`0010` adds cash/geofence/customer-display settings and scanner display channels.
`0011` adds in-app broadcasts and manual tenant withdrawal requests with
idempotent RPCs, audit logs, and reserved-balance checks. `0012` adds
`orders.offline_created_at` for offline order provenance. It does not change
payment status; offline cash orders are still settled only through the normal
server pipeline after reconnection.

## 3. Bootstrap and demo data

```powershell
npm run bootstrap:super-admin
npm run seed:demo
```

Required variables:

- `BOOTSTRAP_SUPER_ADMIN_EMAIL`
- `BOOTSTRAP_SUPER_ADMIN_PASSWORD` (10+ characters)
- `DEMO_USER_EMAIL`
- `DEMO_USER_PASSWORD` (10+ characters)
- optional `DEMO_TENANT_SLUG`

After bootstrap, log in, open `/super-admin/security`, and enroll TOTP. The
super-admin console is locked until MFA is verified. There is intentionally no
UI bypass or recovery endpoint.

Plan prices, quotas, and promotion windows are editable in the super-admin
console. Promotion codes selected during license activation are stored on the
license, recorded as a redemption, and written to the audit log. The one-bonus
per tenant rule still applies even when a promotion has remaining quota.

## 4. Local verification

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

Tests cover order totals and rounding, platform fee/tax arithmetic, license
enforcement and expiry grace, paid-period/bonus arithmetic, promotion windows,
scanner token/session helpers, and key Zod validation boundaries. RLS isolation
still requires tests against the real Supabase project.

## 5. Payments

Online QRIS uses the BinderPay adapter and signed callback endpoint.

- Callback: `POST /api/payments/webhook/binderpay`
- Signature header: `X-SIGNATURE`; algorithm RSA-SHA256 over
  `POST:${path}:${sha256(rawBody)}:${timestamp}`
- Timestamps older than five minutes are rejected
- `X-EXTERNAL-ID` and `payment_webhook_events` deduplicate callbacks
- Provider reference and amount are verified server-side before settlement
- QR scans never mark an order paid
- Cash is settled only by explicit cashier or scanner confirmation

QRIS MPM is implemented. QRIS CPM and DANA Gapura checkout are not implemented.
Do not infer CPM support from BinderPay MPM support. Provider prerequisites,
sandbox mode, status mapping, and limitations are documented in `docs/PAYMENTS.md`.

## 6. Scanner

- Pairing tokens are random, one-time, hashed at rest, and short-lived.
- Phone camera access requires HTTPS.
- HID keyboard-wedge scanners are the compatibility baseline.
- The scanner app queues events in `scanner_scan_events`; the authenticated POS
  subscribes through Supabase Realtime and matches the scanned code to a product SKU.
- Matching events are marked `consumed`; unmatched events are `rejected`.
- Screen Wake Lock is best-effort and released when the page is hidden.

## 7. Offline behavior

The app shell and recently visited pages are cached by `public/sw.js`. Offline
ordering is deliberately limited:

- Cashier POS keeps a queue in the browser scoped to the tenant and cashier.
  Only cash transactions are queued. QRIS and “belum bayar” are disabled while
  `navigator.onLine` is false.
- Public customer orders keep a queue in the browser scoped to the store slug.
  Only cash orders with a captured device location are queued.
- Both queues replay through authenticated server actions. The server
  revalidates products, quantities, prices, discounts, tenant/license status,
  geofence, and idempotency keys. A queued order is never accepted as proof of
  payment.
- Offline cash is recorded as `awaiting_customer`/explicit cash confirmation by
  the normal pipeline after sync. The app never fabricates a `paid` state.
- Queues survive reloads but not clearing site data. The UI warns staff not to
  clear browser data or sign out before the queue drains. The last five synced
  customer orders keep their status links in local storage so the customer can
  reopen tracking after reconnecting.
- Public offline orders older than 24 hours are rejected. POS offline
  transactions older than 7 days are rejected. A queued transaction that fails
  validation stays visible in the queue and can be discarded manually by the
  cashier or customer after confirmation. Discarding is permanent; confirm the
  transaction is not recorded on the server before removing it.
- Expired or malformed queued transactions are removed automatically and kept in
  a short local rejection log (20 POS entries, 10 customer entries) so staff and
  customers can see that the transaction never reached the server. The log can
  be dismissed from the queue panel.
- Future-dated queue timestamps beyond a five-minute clock-skew allowance are
  rejected as invalid.
- The service worker caches only `/pos`, `/scanner`, `/dashboard`, `/order/*`,
  and `/offline`. Super-admin, login, and other authenticated admin pages are
  not cached for offline use.
- The service worker does not cache `POST` requests or `/api/` responses. If a
  submission fails after connectivity drops mid-request, retry it; idempotency
  keys prevent duplicate orders.

## 8. Broadcasts and withdrawals

- Platform broadcasts target tenant admins and appear at `/broadcasts`.
- Tenant admins can broadcast to every active staff member of their own tenant.
  Broadcasts are in-app only; no email or WhatsApp delivery is attempted.
- Withdrawals require tenant-admin access, a minimum of Rp50.000, and available
  manual-ledger balance after reserving other pending requests.
- The target processing window is H+1 business day (Saturday/Sunday skipped).
  Public holidays are not modeled; handle them operationally.
- Platform super admins review requests at `/super-admin/withdrawals`. Marking a
  request paid records a tenant expense with an idempotency key. No bank
  transfer is performed by the app.
- Both features require migrations `0011` and `0012`; before applying them the
  pages show a migration warning rather than crashing.

## 9. Deployment notes

- Keep the service-role key on the server only.
- Set the production URLs, HTTPS scanner host, and Supabase Auth redirect URLs.
- Restrict CORS/redirect URLs to the intended domains.
- Do not enable maintenance mode casually; public ordering and tenant access have
  separate license enforcement.
- Confirm the legal pages show the current effective date and contact channel before launch.
- Configure backups, log monitoring, uptime checks, and an incident contact.
- Verify storage policies and upload size limits in the deployed environment.
- Run the RLS and role checks against a staging Supabase project before production.
- The included rate limiter is process-local. For multi-instance or serverless
  production, use a shared Redis/database-backed limiter or enforce equivalent
  limits at the edge; separate instances do not share counters.

### 9.1 API platform on `api.omzetara.biz.id`

`apps/api` is the single implementation (Fastify + Supabase). On the Vercel
deployment it is mounted through Next route handlers so the API hostname returns
JSON instead of the Next 404/marketing HTML:

- `src/app/health/route.ts` and `src/app/health/[...path]/route.ts` serve
  `/health`, `/health/live`, and `/health/ready`.
- `src/app/v1/route.ts` and `src/app/v1/[...path]/route.ts` serve `/v1/*`.
- `src/lib/api-server.ts` adapts each request with Fastify `inject`; no second
  business logic is duplicated.
- Root `vercel.json` adds no-store headers and an `X-Omzetara-API` marker for
  API responses. Set `API_BASE_URL` in Vercel Project Settings → Environment
  Variables (Production and Preview); the legacy `vercel.json` `env` property
  is deprecated.

Required Vercel environment variables (server-only):

- `SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_JWT_SECRET` is optional; when absent the API verifies Supabase JWTs
  through the project JWKS endpoint.
- `API_BASE_URL` must be set in Project Settings (default target:
  `https://api.omzetara.biz.id`); override only if the API moves to a separate
  host (for example a container running `apps/api` directly).

Verify after deploy:

```bash
npm run verify:api
# or:
curl -i https://api.omzetara.biz.id/health
curl -i https://api.omzetara.biz.id/v1/admin/api/overview
```

`/health` must return `application/json` with `{"status":"ok"}`. The protected
admin probe may return `401`/`403` JSON, but it must never return HTML.

To run `apps/api` standalone instead (Docker/Node/Render/Fly/Railway), keep the
same `API_BASE_URL` pointed at that host and set `API_HOST`, `API_PORT`,
`API_CORS_ORIGINS`, and the Supabase/JWT variables there. Do not run both the
Next adapter and a standalone API on the same hostname at once.
