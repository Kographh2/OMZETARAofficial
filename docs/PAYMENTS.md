# Payments and QRIS Integration

## Product distinction
- QRIS MPM: the merchant displays a QR and the customer scans it. OMZETARA uses this model through BinderPay.
- QRIS CPM: the customer displays a QR and the merchant scans it. This is not implemented and must not be assumed from MPM support.
- DANA Gapura checkout and DANA QRIS CPM are separate products/integrations. Neither is implemented by the BinderPay adapter.
- A QR scan only proves that a code was read. It never proves payment success.

## OMZETARA payment domains
1. License payments: handled manually through WhatsApp and verified by the platform super admin. No online checkout.
2. Tenant customer payments: belong to the tenant merchant. Settlement must follow an approved BinderPay merchant/submerchant model.
3. Platform order fee: a fixed Rp50 added to each non-empty order total and recorded separately in the ledgers. It is not tenant revenue.
4. Cash: recorded only after an explicit cashier or scanner confirmation. Scanning an order QR alone must never mark cash paid.

OMZETARA does not pool independent merchants' funds or redistribute them without explicit written provider approval and legal review.

**Current implementation limit:** the adapter reads one deployment-level set of BinderPay credentials (`BINDERPAY_PARTNER_ID`, keys). It does not store per-tenant merchant credentials or route submerchant IDs. Do not enable `BINDERPAY_ENV=production` until BinderPay has approved this exact merchant/settlement model in writing and the implementation matches that approval. Per-tenant direct settlement and approved submerchant routing remain open work.

## BinderPay QRIS flow
- Adapter: `src/lib/payments/binderpay.ts`.
- Production base URL: `https://api.binderpay.id`; sandbox: `https://api-sandbox.binderpay.id`.
- Generate: `POST /v1.0/qr/qr-mpm-generate`.
- Query: `POST /v1.0/qr/qr-mpm-query`.
- Cancel: `POST /v1.0/qr/qr-mpm-cancel`.
- Callback: `POST /v1.0/qr/qr-mpm-notify`.
- Signature string: `POST:${path}:${sha256(rawBody)}:${timestamp}`, signed with the deployment BinderPay RSA private key.
- Callback uses the BinderPay public key to verify `X-SIGNATURE`; reject timestamps older than five minutes.
- BinderPay may retry callbacks up to three times. Deduplicate with `payment_webhook_events` and `X-EXTERNAL-ID`.
- Callback success response is exactly `{ "responseCode": "2005200", "responseMessage": "Successful" }`.
- QRIS validity is 30 minutes, sent with a Jakarta `+07:00` timestamp.
- `amount.value` is the finalized order total formatted with two decimals.
- Provider amount may exceed the order total because of provider fees. Accept only an amount at least equal to the finalized order total, and settle only the order total.
- Status mapping: `00` paid, `01/02/03` processing, `04` refunded, `05` cancelled, `06` failed, `07` expired, plus textual equivalents.
- QRIS becomes paid only after a verified callback or verified status query. The browser cannot mark it paid.

## Order and payment state
- `created -> awaiting_customer -> processing -> paid`
- Alternative terminal states: `failed`, `expired`, `cancelled`, `refunded`, `under_review`.
- Online QRIS: order is created with no payment method, then a BinderPay QRIS payment is created with idempotency key `order:{orderId}:qris`.
- Online cash: order is created with no payment method, then a cash payment enters `awaiting_customer` with idempotency key `order:{orderId}:cash`.
- Scanner cash: a paired scanner opens the order QR, identifies the awaiting cash payment, and asks for explicit confirmation. Only the confirmed server request calls `settle_order_payment`.
- POS cash: the cashier records cash received in POS; this is also an explicit confirmation.
- Refunds: only payment status is updated today. Financial reversal and reconciliation against `settle_order_payment` are not implemented.

## Cash geofence
- Store coordinates are saved from the settings page by a tenant admin. Automatic detection runs only when coordinates have not been saved yet; an admin must press “Deteksi ulang” to move an existing store location.
- Default radius is 400 m and is configurable from 50 to 5000 m.
- A public order submission includes coordinates with accuracy up to 200 m and timestamp age up to two minutes.
- Server validation uses Haversine distance; the client-side result is not trusted.
- Browser geolocation cannot reliably detect mock location. The geofence is best-effort fraud friction, not proof of physical presence.

## Webhook handling
- Verify signature before parsing or trusting payload fields.
- Verify merchant, order reference, provider reference, amount, and currency on the server.
- Store the provider event uniquely and apply updates idempotently.
- Handle duplicate and out-of-order events: terminal failures are not regressed by stale processing events, and a refunded payment is never re-settled by a late paid event.
- Reconcile missing callbacks through the BinderPay status query when possible.
- Never log secrets, full callback payloads containing sensitive data, or private keys.

## Configuration
Required for online QRIS:
- `BINDERPAY_PARTNER_ID`
- `BINDERPAY_PRIVATE_KEY`
- `BINDERPAY_PUBLIC_KEY`

Optional:
- `BINDERPAY_ENV` (`sandbox` or `production`; default sandbox)
- `BINDERPAY_BASE_URL`
- `BINDERPAY_CHANNEL_ID` (default `QRIS`)

If credentials are incomplete, online QRIS stays disabled. `src/instrumentation.ts` warns about incomplete or invalid configuration at startup. There is no mock payment adapter and no fake live success path.

## Sandbox
BinderPay sandbox mode is the default and is selected unless `BINDERPAY_ENV=production` is set explicitly. It uses the same signed API and callback path as production. Tests may replace the adapter with a mock, but application UI must never claim a mock payment is real. Production QRIS remains a go-live blocker until provider approval, the settlement model, production credentials, and callback configuration are confirmed.
