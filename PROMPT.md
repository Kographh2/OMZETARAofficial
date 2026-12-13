# MASTER BUILD PROMPT — OMZETARA

Act as a senior product engineer, SaaS architect, UX designer, database engineer, and security-focused full-stack developer. Build **OMZETARA**, a multi-tenant POS SaaS platform for Indonesian MSMEs.

**Brand:** OMZETARA  
**Tagline:** Urusan jualan, beres.

Read `AGENTS.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY_AND_ROLES.md`, `docs/SCANNER_SPEC.md`, `docs/PAYMENTS.md`, `docs/LEGAL_TEMPLATES.md`, and the Supabase migration before coding.

## Product vision

OMZETARA provides each licensed business with:
1. A POS cashier and tenant admin dashboard.
2. A public self-ordering website accessible by a unique QR/link.
3. Product, category, inventory, order, queue, and reporting management.
4. Tenant-specific branding (logo, store name, colors, font).
5. Optional phone-as-scanner PWA and compatible physical QR scanners.
6. Separate finance reporting for the tenant and platform owner.
7. A platform super-admin console to manage tenants, licenses, plans, users, audit events, and platform operations.

This is a multi-tenant SaaS, not a single-store POS. Data isolation is a first-class requirement.

## Domain behavior

- `domain.biz.id/` is the public OMZETARA marketing homepage. It must not show any tenant's menu.
- `product.domain.biz.id` is the product sales/marketing site: features, plan comparison, FAQ, contact, and WhatsApp purchase CTA.
- `pos.domain.biz.id` is the authenticated application: super admin, tenant admin, and cashier interfaces according to role.
- `scanner.domain.biz.id` is the scanner PWA.
- `api.domain.biz.id` is optional. Initially Next.js route handlers may serve the API.
- Public tenant menu/order page: `domain.biz.id/order/{slug}`.
- The root domain must never infer a tenant from a previous visitor, cookie, IP, or last-used tenant.
- Unknown, inactive, expired, suspended, or blocked tenant slug must show a safe unavailable/404 page and never leak another tenant's data.
- Reserve routes such as `/admin`, `/login`, `/api`, `/order`, `/terms`, `/privacy`, `/pricing`, `/contact`, `/about`, `/status`, `/help`.

## Roles

### Platform super admin
- Full platform administration.
- Create, edit, activate, suspend, block, and revoke tenant licenses.
- Configure plans, prices, durations, limits, and promotions.
- View tenant list, license state, usage metrics, platform revenue/expenses, audit logs, and operational alerts.
- View tenant transaction summaries only for legitimate support/operations and with audit logging.
- Cannot silently alter tenant financial records.
- Support account-level security, 2FA, reason-required suspension, and an appeal/review process.

### Tenant admin
- Owns/manages the tenant workspace.
- Manage store profile, logo, theme, font, menu, categories, products, prices, inventory, staff, branches if plan permits, devices, orders, queue, payment settings, expenses, and reports.
- Generate public ordering URL and QR.
- Generate scanner pairing sessions.
- Cannot access other tenants or platform-level administration.

### Cashier
- Operate assigned branch/register.
- Create orders, accept/prepare/complete orders according to permissions.
- View only permitted operational data.
- Cannot edit platform settings, licenses, or tenant owner settings.
- All actions attributed to the authenticated user.

## License and sales model
- License purchase is manually handled through WhatsApp, not an online checkout.
- Product site plan CTA opens WhatsApp with a prefilled message including selected plan code and a non-sensitive lead reference.
- Do not include secret, payment credentials, or personal data in the WhatsApp URL.
- Platform super admin verifies payment outside the application and activates/extends the license in the admin console.
- Trial for eligible new registrations: 3 months.
- Eligible purchase of any plan adds 2 bonus months after the paid duration. Make this configurable, show the calculation, record the promotion source, and prevent repeat abuse.
- Initial suggested monthly pricing (editable, not hardcoded):
  - Starter: Rp79,000/month, 1 outlet, 2 cashier accounts, up to 100 products.
  - Growth: Rp149,000/month, 1 outlet, 5 cashier accounts, product limit configurable.
  - Business: Rp249,000/month, up to 3 outlets, 15 cashier accounts.
  - Enterprise: custom quote.
- These are launch hypotheses for validation, not guaranteed market prices. Super admin can configure all plans and quotas.
- Do not automatically suspend or delete tenant data on expiry. Use configurable grace period and read-only/unavailable behavior, with clear notice and export/support path.

## POS and self-ordering
- Responsive cashier UI optimized for tablet and desktop.
- Fast product search, category filter, cart, quantity, modifiers/add-ons, notes, discounts (permission-controlled), tax/service charge settings, order type, and receipt.
- Order types: dine-in, takeaway, pickup; table management can be a later phase.
- Public customer ordering is mobile-first.
- Customer opens `/order/{slug}`, sees that store's logo/name/menu, selects products and options, enters required order details, chooses allowed fulfillment/payment option, submits order, and receives order number/status.
- Store admin can enable/disable self-ordering, configure opening hours, availability, order acceptance, pickup/dine-in, minimum order, and customer fields.
- Use unique public slug and strict tenant resolution.
- QR code is a link to the tenant's public ordering page, not a payment QR.

## Customization
- Tenant admin can upload logo and banner, set store name, description, theme colors, and select:
  1. default font,
  2. curated Google Fonts,
  3. custom `.ttf` or `.otf` font upload.
- Validate MIME, extension, file signature where practical, file size, and ownership. Store uploads in tenant-scoped storage paths.
- Custom font license/usage rights are tenant responsibility; require confirmation checkbox.
- Sanitize SVG or disallow SVG if safe sanitization is unavailable.
- Offer preview and reset-to-default.
- Never allow arbitrary HTML/JS/CSS injection.

## Scanner PWA
- Dedicated `scanner.domain.biz.id`.
- Admin creates a short-lived pairing QR from POS device settings.
- Phone opens one-time pairing URL, authenticates/pairs to a specific tenant, branch, register, and scanner session.
- Show a first-use installation prompt explaining Add to Home Screen. Provide supported browser instructions.
- Camera scanner uses `getUserMedia` on HTTPS and a maintained QR decoding library.
- Support camera switch, torch when available, vibration/sound, connection status, reconnect, disconnect, and wake-lock preference.
- Physical scanner baseline: USB/Bluetooth HID keyboard wedge that types decoded QR payload into focused input. Add optional WebHID/WebUSB only with browser capability checks.
- POS settings can select phone scanner or physical scanner. Show only devices actually paired/available; never fabricate connected devices.
- Scanner receives a QR payload and forwards it securely to backend. It must not mark payment successful.
- Payment backend validates payload and sends it to the approved acquirer. Only provider result/webhook can mark payment paid.
- Show clear states: unpaired, pairing, connected, scanning, processing, approved, declined, expired, disconnected, unsupported.
- Wake Lock is best-effort; explain browser/OS limitations. Provide screen timeout guidance.

## Payment architecture
- Implement a provider adapter interface, initially with a sandbox/mock provider that cannot be enabled in production.
- Separate ordinary checkout/MPM from CPM Acquirer.
- DANA Gapura must not be assumed to provide CPM simply because it supports QRIS checkout.
- CPM feature flag remains disabled until provider supplies written approval, CPM Acquirer API specification, credentials, merchant onboarding, settlement model, and production approval.
- Support provider callback/webhook signature verification, idempotency, reconciliation, duplicate/out-of-order event handling, and transaction status polling as fallback where permitted.
- Do not build a pooled master account for independent merchants without explicit written provider approval and legal review.
- Preferred target: each tenant merchant is onboarded and settlement goes directly to that merchant where provider supports it. If approved master/submerchant model is provided, implement only the provider-approved structure.
- Keep platform license payments separate from store customer payments.
- Never store PAN, PIN, OTP, wallet credentials, or sensitive payment authentication data.

## Finance and reports
- Tenant finance: tenant sales, refunds/voids, discounts, expenses, cash movements, payment method summary, daily/monthly reports.
- Platform finance: license revenue, refunds, operational expenses, provider/platform costs, net operating result.
- Never combine tenant gross sales with platform revenue.
- Use append-only ledger entries or auditable financial records. Corrections use reversal/adjustment entries, not silent edits.
- Export PDF and XLSX with date filters, tenant filters (super admin), category filters, generated timestamp, timezone, totals, and clear report labels.
- Protect exports with role checks and avoid public permanent URLs.

## Legal and policies
Create public legal pages for Terms of Service, Privacy Policy, Subscription & License Policy, Refund/Cancellation Policy, Acceptable Use Policy, Scanner Device Policy, and Data Processing Notice.
- Publish the pages without placeholders or review banners.
- Explain data controller/processor roles, data retention, user rights, security, subprocessors, cookies, and contact route through /contact.
- Use OMZETARA as the service provider. Do not invent a legal entity name, address, registration number, or compliance status.
- Include prohibited use, abuse handling, suspension reasons, notice, appeal, and data export/retention rules.
- Do not claim compliance certifications that have not been obtained.

## UX / visual system
- Minimal, practical, professional, warm, and familiar to Indonesian MSMEs.
- Avoid AI-looking UI: no excessive gradients, glass effects, floating decorative blobs, overlarge rounded cards, fake analytics, unnecessary illustrations, or vague marketing copy.
- Use a restrained palette: ink/navy, warm off-white, neutral gray, and one orange accent. Verify contrast.
- Use a readable sans-serif typeface. Keep data tables dense but legible.
- Clear navigation, predictable buttons, compact forms, real empty states, loading skeletons, inline validation, confirmation dialogs for destructive actions.
- Avoid showing too many charts; prioritize actionable numbers and tables.
- Mobile-first for ordering/scanner, desktop/tablet-first for cashier/admin.
- Use Indonesian as default interface language. Keep code identifiers and developer docs in English.
- All dates and currency formatted for Indonesia (IDR, Asia/Jakarta).
- Tagline exact spelling: “Urusan jualan, beres.”

## Required pages
Public:
- `/` marketing homepage
- `/pricing`
- `/features`
- `/faq`
- `/contact`
- `/terms`
- `/privacy`
- `/subscription-policy`
- `/refund-policy`
- `/acceptable-use`
- `/scanner-policy`
Ordering:
- `/order/[slug]`
App:
- `/login`
- `/dashboard`
- `/pos`
- `/orders`
- `/products`
- `/categories`
- `/inventory`
- `/staff`
- `/branches`
- `/devices`
- `/customization`
- `/finance/income`
- `/finance/expenses`
- `/reports`
- `/settings`
Super admin:
- `/super-admin`
- `/super-admin/tenants`
- `/super-admin/licenses`
- `/super-admin/plans`
- `/super-admin/finance`
- `/super-admin/audit-logs`
- `/super-admin/settings`
Scanner:
- `/` scanner landing/pair state
- `/pair/[token]`
- `/session/[id]`

## Implementation sequence
1. Inspect repository and existing Supabase setup. Do not overwrite existing project config without review.
2. Establish design tokens, brand assets, route groups, Supabase clients, auth and role guards.
3. Implement schema, migrations, RLS, seed data, tenant isolation tests.
4. Implement super admin and tenant onboarding/license management.
5. Implement products/categories/branches/staff.
6. Implement POS order lifecycle and public self-ordering.
7. Implement tenant customization and storage policies.
8. Implement scanner pairing and device UI with mock scan events first.
9. Implement finance ledgers and exports.
10. Implement payment provider adapter and sandbox tests.
11. Add CPM adapter only after approved provider documentation is supplied.
12. Complete policy templates, tests, accessibility, responsive QA, and deployment docs.

Do not stop at a static design. Build functional workflows in phases, and report what is genuinely implemented versus stubbed.
