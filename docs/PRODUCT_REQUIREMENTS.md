# OMZETARA — Product Requirements Document

## 1. Product identity
- Brand: OMZETARA
- Tagline: Urusan jualan, beres.
- Category: Multi-tenant POS SaaS + self-ordering + device scanner.
- Audience: Indonesian MSMEs, food stalls, cafes, restaurants, small retail stores.
- Product principle: simple enough for daily operations, powerful enough for growing stores.

## 2. Domain map
| Host | Purpose |
|---|---|
| `domain.biz.id` | Official marketing homepage. Root has no tenant menu. |
| `product.domain.biz.id` | Product marketing, pricing, FAQs, WhatsApp sales. |
| `pos.domain.biz.id` | Authenticated POS and admin app. |
| `scanner.domain.biz.id` | Phone scanner PWA and pairing. |
| `api.domain.biz.id` | Optional API host; Next.js route handlers can serve initially. |

Tenant order URL: `https://domain.biz.id/order/{slug}`.

Root `/` is always marketing. Never resolve tenant based on previous visitor, cookie, IP, or browser state.

## 3. Personas
- Platform owner: owns OMZETARA and manages the SaaS.
- Tenant admin: buys/receives a license and controls their own store.
- Cashier: processes orders for assigned store/branch.
- Customer: browses a store's public menu and orders.
- Scanner operator: pairs phone or hardware scanner to a register.

## 4. Core modules
### Platform operations
- Tenant lifecycle and status.
- License creation, activation, extension, suspension, revocation.
- Configurable plans and promotion rules.
- Platform revenue/expense ledger.
- Tenant activity and usage monitoring.
- Audit logs and support notes.
- Platform settings and announcements.

### Tenant operations
- Store profile, logo, colors, fonts.
- Fixed 1% sales tax on tenant orders; tax is not manually configurable.
- Product and category management.
- Variants, modifiers, add-ons, notes.
- Inventory and availability.
- Staff, roles, branch/register assignment.
- POS cart and checkout.
- Orders, preparation statuses, queue display.
- Self-ordering settings and QR link generation.
- Payment settings, subject to approved provider onboarding.
- Income/expense records and reports.
- Device pairing and scanner status.

### Customer self-ordering
- Mobile-first menu page.
- Store identity and open/closed status.
- Search/filter categories.
- Product detail, options, quantity, notes.
- Cart and order summary.
- Dine-in/takeaway/pickup options configured by store.
- Customer name/contact fields configurable and minimized.
- Order number and status.
- Clear notice if store unavailable or ordering closed.

## 5. License and promotion rules
- License sold manually via WhatsApp.
- CTA opens WhatsApp with selected package, plan code, and lead reference.
- Do not include sensitive customer data in the link.
- Super admin verifies payment manually and activates license.
- Eligible new account trial: 3 calendar months.
- Any eligible purchased plan receives 2 bonus months after paid duration.
- Promotion configurable by start/end date, eligibility, and maximum uses.
- Record `trial_started_at`, `paid_period_start`, `paid_period_end`, `bonus_days`, and final `expires_at`.
- Do not apply bonus twice to same qualifying purchase.
- Expired tenants enter configurable grace/read-only mode; no automatic data deletion.
- Prices and quotas are configurable. Suggested launch prices:
  - Starter Rp79,000/month.
  - Growth Rp149,000/month.
  - Business Rp249,000/month.
  - Enterprise custom quote.
- Suggested quotas are initial assumptions and should be validated with actual operating costs and customer interviews.

## 6. Finance
Tenant finance:
- Sales, refunds, voids, discounts, expenses, cash adjustments.
- Tenant sales exclude the Rp50 platform order fee.
- Daily/weekly/monthly/custom date filters.
- Payment method reconciliation.
- PDF/XLSX export.
Platform finance:
- License sales as platform sales.
- Fixed Rp50 platform order fee per non-empty order, recorded separately from tenant sales.
- Platform expenses.
- Refunds/adjustments.
- Hosting, storage, domain, support, marketing costs.
- Net operating result.
- Tenant sales are not platform revenue.
All money stored as integer IDR. Every financial change auditable.
The platform order fee is added to the customer total and shown on receipts. Until an approved provider settlement/split mechanism exists, it remains an accrued ledger charge and is not described as automatically collected.

## 7. Customization
- Store name, description, logo, banner, theme colors.
- Default font.
- Curated Google Fonts selection.
- Custom TTF/OTF uploads, with license confirmation.
- Tenant-scoped storage.
- Font preview, reset, and fallback.
- Safe image/font validation and upload size limits.
- No arbitrary CSS/JS/HTML injection.

## 8. Monitoring
Super admin sees:
- Tenant status and license expiry.
- Last login and recent activity.
- Active cashier count.
- Order counts and sales summaries.
- Paired scanner devices.
- Failed login/abuse signals.
- Audit log and moderation action.
Access to tenant details must be role-gated and logged.

## 9. Non-goals for first release
- Automatic online sale of OMZETARA licenses.
- Unapproved pooled payment aggregation.
- Claiming QRIS MPM support equals QRIS CPM support, or assuming unapproved DANA capabilities.
- Native mobile apps.
- Offline payments or guaranteed offline sync. Cash-only POS and customer
  order queues are best-effort and are replayed through the normal server
  pipeline; QRIS is never offered offline.
- Advanced accounting/tax filing.
- Multi-country currencies.
