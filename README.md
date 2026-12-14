# OMZETARA — OpenCode Project Blueprint

**Tagline:** Urusan jualan, beres.

This package is the product brief, architecture blueprint, implementation instructions, starter Supabase schema, and brand assets for OMZETARA: a multi-tenant POS SaaS with self-ordering, tenant customization, license management, reporting, and a scanner-device web app.

## Important implementation constraints

1. Use the existing Supabase project selected by the project owner. Do not create or assume a new Supabase project.
2. Payment integrations must be provider-adapter based. Do not claim DANA Gapura supports QRIS CPM unless DANA explicitly approves and provides the relevant CPM Acquirer access.
3. DANA Gapura checkout and QRIS Customer-Presented Mode (CPM) are separate capabilities. The CPM flow requires an approved CPM acquirer integration. Do not simulate successful payment based on QR decoding.
4. The initial license sales flow is manual via WhatsApp. Do not build an online license checkout unless explicitly requested later.
5. Platform finance, tenant store sales, and customer payment records must be separated. Never count tenant sales as OMZETARA revenue.
6. Never store payment secrets in browser code, public environment variables, or the database in plaintext.
7. This is a build specification, not legal or payment-provider approval. Legal and policy pages are published at /terms, /privacy, and related routes.

## Quick start

- Read `AGENTS.md` first.
- Read `PROMPT.md` for the complete implementation prompt.
- Read `docs/PRODUCT_REQUIREMENTS.md` and `docs/ARCHITECTURE.md`.
- Review the migrations in `supabase/migrations/` before applying them.
- Copy `.env.example` to `.env.local` (or `.env`) and fill in values from the existing Supabase project.
- Follow `docs/SETUP_AND_DEPLOYMENT.md` for migrations, bootstrap, verification, and deployment.
- Build in phases. Do not attempt to implement live payments before provider access is approved.

## Domains

- `domain.biz.id`: public brand/marketing homepage. Root path `/` never displays a tenant menu.
- `product.domain.biz.id`: product landing page, plans, features, FAQ, and WhatsApp sales CTA.
- `pos.domain.biz.id`: authenticated POS application, tenant admin dashboard, cashier interface.
- `scanner.domain.biz.id`: paired scanner PWA for phone cameras and compatible HID scanners.
- `api.domain.biz.id`: API platform hostname. Backend `apps/api` (Fastify) disajikan
  lewat route handler Next di deployment yang sama, sehingga semua respons berupa
  JSON (`application/json`). Pastikan `API_BASE_URL` di web app menunjuk ke
  `https://api.omzetara.biz.id` dan verifikasi dengan `npm run verify:api`.

Tenant ordering links use:
`https://domain.biz.id/order/{tenant-slug}`

A tenant-specific custom subdomain can be a later optional feature, not a prerequisite.
