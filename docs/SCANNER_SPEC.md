# Scanner PWA Specification

## Purpose
A companion web app at `scanner.domain.biz.id` that pairs a phone or compatible physical QR scanner to a specific tenant branch/register.

## Pairing flow
1. Tenant admin opens POS > Devices > Add scanner.
2. Chooses Phone scanner.
3. Server creates random one-time token, hashed at rest, expires quickly (suggest 2–5 minutes), single use.
4. POS shows QR with pairing URL.
5. Phone opens scanner domain and exchanges token server-side.
6. User authenticates or confirms pairing to tenant/register.
7. Device record is created; pairing token is invalidated.
8. POS and phone show connected state.
9. Admin can revoke device at any time.

## Security
- Pair token is not a login credential.
- Token cannot be reused.
- Pairing bound to tenant, branch, register, and initiating user.
- Device can be revoked.
- Re-authenticate on session expiry.
- Do not place provider secret, Supabase service role, or permanent session token in QR.
- Rate limit pairing attempts.

## Phone camera
- HTTPS required.
- Request camera permission only after user action.
- Use `getUserMedia`.
- Support rear camera preference and camera switch.
- Torch only if browser/device supports it.
- Sound/vibration best effort.
- Handle permission denied, camera busy, unsupported, and disconnect.
- QR decoder returns payload to secure backend channel.
- Scanning payload does not equal payment success.

## Order QR and cash confirmation
- A scanner recognizes public order-status URLs under `/order/{slug}/status/{token}`.
- The server resolves the order only inside the scanner device's tenant, and rejects a mismatched branch.
- Scanning alone never marks an order paid. The scanner shows the order and asks for explicit confirmation.
- Cash confirmation is available only when the latest payment is cash and `awaiting_customer`.
- QRIS stays `awaiting_customer` until a verified BinderPay callback or status check.
- The confirmation request is rate-limited and writes through `settle_order_payment`, which records an audit log.
- Product barcode scans still enter `scanner_scan_events` for the authenticated POS.

## Customer display
- A device paired as `customer_display` opens `/display` and receives a 365-day device session.
- The display stores no permanent user login. Revoking the device revokes its sessions.
- POS broadcasts non-sensitive cart/order state to `customer-display:{channelKey}`.
- The display subscribes to `pos-state` and announces readiness with `display-ready`.
- Customer display state never includes customer contact details, payment secrets, or service credentials.
- The order display page (`/orders/[id]?display=1`) republishes QRIS/cash/paid state to a paired display for the order's branch.
- Display connections are best-effort; reconnect and offline states must be visible.

## Physical scanners
Baseline: USB/Bluetooth scanner in HID keyboard mode. Keep a focused scanner input and detect completed scan using configurable suffix (Enter/Tab) and debounce.
Optional WebHID/WebUSB only after feature detection and browser compatibility testing.
Do not promise every Bluetooth scanner can be enumerated by a website.

## PWA and wake lock
- Web app manifest, icons, service worker.
- Explain Add to Home Screen on supported platforms.
- Installation prompt can be a product policy but is not universally enforceable.
- Screen Wake Lock API where supported and while page visible.
- Reacquire on visibility change if user preference is enabled.
- Display clear notice that OS power saving, low battery, browser behavior, and device settings may still turn screen off.
- Offer manual device settings guide.

## UI states
Unpaired, awaiting permission, pairing, connected, scanning, processing, approved, declined, expired, disconnected, unsupported.
Only backend/provider response can show approved.
