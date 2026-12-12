# AGENTS.md — Instructions for OpenCode

You are implementing OMZETARA, a production-minded multi-tenant POS SaaS. Follow these instructions throughout the repository.

## Brand and UX
- Product name: **OMZETARA**
- Tagline: **Urusan jualan, beres.**
- Visual direction: minimal, practical, calm, trustworthy, efficient, human-made.
- Avoid the generic "AI SaaS" look: no gratuitous gradients, glowing blobs, glassmorphism, oversized rounded cards everywhere, random abstract illustrations, excessive badges, or marketing jargon.
- Prefer clear typography, restrained colors, compact spacing, simple borders, subtle shadows, clear tables, useful empty states, and obvious actions.
- Use a consistent design system. Primary UI should feel like a polished Indonesian business tool, not an AI-generated template.
- Mobile-first for customer ordering and scanner; desktop/tablet-first for cashier and admin.
- Use the supplied SVG wordmark in `public/brand/`. Do not redraw or alter the brand spelling.

## Engineering rules
- TypeScript strict mode.
- Use Next.js App Router.
- Use Supabase for database, authentication, storage, and realtime where appropriate.
- Do not hardcode secrets. Validate environment variables at server startup.
- Keep all privileged Supabase service-role operations server-side only.
- Use Supabase RLS as the security boundary. Never rely only on client-side tenant filtering.
- Every tenant-owned record must be scoped by `tenant_id` and checked against the authenticated user's membership.
- Use server-side authorization for every privileged operation.
- Use Zod (or equivalent schema validation) at API boundaries.
- Use database transactions/RPC for multi-step financial writes.
- Use integer minor units for money (IDR integer rupiah; do not use floating-point arithmetic).
- Store timestamps in UTC; display in Asia/Jakarta by default, with locale-aware formatting.
- Use idempotency keys for order/payment creation and webhook processing.
- Record audit logs for sensitive administrative actions.
- Do not log passwords, access tokens, full payment payloads containing sensitive data, or secret keys.
- Use secure, httpOnly, sameSite cookies for app sessions where applicable.
- Add rate limits to authentication, pairing, public order creation, and webhook endpoints.
- Use accessible semantic HTML and keyboard navigation.
- Add loading, error, empty, and success states to every major workflow.
- Write tests for tenant isolation, role permissions, license enforcement, order totals, and payment state transitions.

## Payment safety — non-negotiable
- A QR scan only means a code was read. It does not mean a payment succeeded.
- Only mark an order `paid` after a verified provider/acquirer response or authenticated webhook.
- Verify webhook signatures and provider references on the server.
- Handle duplicate and out-of-order webhooks safely.
- Never trust a client-supplied amount, tenant ID, payment status, or provider response.
- Implement provider adapters. Keep provider-specific logic isolated.
- DANA Gapura checkout and DANA QRIS CPM Acquirer must be treated as distinct products/integrations.
- CPM is disabled behind a feature flag until a provider-approved CPM Acquirer contract, credentials, technical specification, and production approval exist.
- Do not build payment aggregation or pooled settlement for independent merchants without explicit written provider approval and legal review.
- The preferred target architecture is direct settlement to each tenant merchant account where supported and approved. If a provider offers an approved master/submerchant structure, implement only the exact approved settlement model.
- Until approved, use a clearly labelled sandbox/mock payment adapter that cannot be mistaken for real payment.

## Product scope
- Roles: `platform_super_admin`, `tenant_admin`, `cashier`.
- Platform super admin is separate from tenant admins.
- Tenant admins manage their own store, staff, products, orders, settings, devices, and reports.
- Tenant admins cannot view or modify other tenants.
- Public root domain `/` is OMZETARA marketing only; never show a store menu there.
- Public ordering is available only at `/order/{slug}` after resolving an active tenant.
- License sales are handled manually through WhatsApp. Admin activation is performed by platform super admin after payment verification.
- Trial: 3 months for eligible new tenant registrations. Purchase of any eligible plan adds a 2-month bonus after the purchased period, according to configurable promotion rules. Prevent abuse and clearly show expiry calculation.
- All plan prices and limits must be configurable by platform super admin; initial suggested pricing is documented in product requirements and must not be hardcoded.

## Scanner requirements
- Support phone camera scanning through HTTPS browser APIs.
- Support compatible USB/Bluetooth HID keyboard-wedge scanners as the broad-compatibility baseline.
- WebHID/WebUSB are optional progressive enhancements and must be feature-detected.
- Pairing uses a short-lived, one-time, random pairing token. Never place permanent credentials in a QR code.
- Phone scanner communicates to the correct tenant/branch/POS session via authenticated realtime channel.
- Support camera selection, torch if available, sound/vibration where supported, connection status, reconnect, disconnect, and configurable screen-awake preference.
- Use Screen Wake Lock API only when supported; release/reacquire appropriately. Never promise a phone screen will remain awake indefinitely.
- PWA installation prompt is guidance; browser support varies. If the product owner wants installation required by policy, provide a clear fallback/help flow and do not falsely claim installation is technically mandatory for camera access.

## Deliverables
- Working responsive application, not just static mockups.
- Supabase migrations and RLS policies.
- Seed data for local development.
- `.env.example`.
- Unit/integration tests for critical flows.
- Setup and deployment documentation.
- Legal-policy draft pages marked “template — review required”.
- No fake live payment success.
- No invented provider capabilities.
