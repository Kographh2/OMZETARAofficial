# Implementation Checklist

`[x]` means implemented in code and covered by the local checks listed in
`docs/SETUP_AND_DEPLOYMENT.md`. Database/RLS behavior still needs staging
verification for every item. `[ ]` items are not done or not yet verified.

## Phase 0 — repository and Supabase
- [x] Inspect existing repo and preserve working configuration.
- [ ] Confirm Supabase project URL and keys are configured locally.
- [x] Review migrations against the application schema.
- [x] Set up the local environment and `.env.example`.
- [ ] Add CI lint, typecheck, tests.

## Phase 1 — identity and tenancy
- [x] Auth screens.
- [x] Profile creation.
- [x] Platform super-admin bootstrap done securely, not by public signup role field.
- [x] Tenant creation.
- [x] Membership and role guards.
- [ ] RLS tests for cross-tenant isolation (policies written, staging DB run pending).
- [x] Audit log.

## Phase 2 — licensing
- [x] Configurable plans.
- [x] Trial rules.
- [x] Two-month purchase bonus.
- [x] WhatsApp lead CTA.
- [x] Manual payment verification workflow.
- [x] Activation/extension/suspension.
- [x] Expiry and grace state.

## Phase 3 — POS and ordering
- [x] Product/category CRUD.
- [x] Branch/register.
- [x] Cart and order calculation.
- [x] Discounts/fees with permissions.
- [x] Customer ordering page.
- [x] Unique slug and QR generation.
- [x] Queue and status realtime.
- [x] Receipt/print support.

## Phase 4 — branding and scanner
- [x] Logo/banner upload.
- [x] Theme colors.
- [x] Default/Google/custom fonts.
- [x] TTF/OTF validation and license confirmation.
- [x] Official OMZETARA mark, wordmark, app icon, favicons, and OG image.
- [x] Branded loading screen for online order submission.
- [x] Pairing token lifecycle.
- [x] Phone PWA camera.
- [x] HID scanner input.
- [x] Realtime scanner status.
- [x] Wake Lock best-effort and help copy.
- [ ] Brand and scanner visual QA on real Android/iOS devices.

## Phase 5 — finance
- [x] Tenant income/expense.
- [x] Platform ledger.
- [x] Separate sales and platform revenue.
- [x] PDF export.
- [x] XLSX export.
- [x] Audit trail.
- [ ] Reconciliation and exception review workflow.

## Phase 6 — payments
- [x] BinderPay QRIS MPM adapter.
- [ ] BinderPay sandbox credentials and callback test.
- [ ] BinderPay merchant approval and production credentials.
- [ ] Settlement model documented with BinderPay.
- [x] Signature verification.
- [x] Idempotent webhooks.
- [ ] Refund reversal and payment reconciliation.
- [ ] Production security review.
- [x] Cash confirmation with configurable geofence.
- [x] Customer display with paired device channel.

## Phase 7 — legal and release
- [x] Legal template pages marked “template — review required”.
- [ ] Replace legal placeholders after counsel review.
- [ ] Legal review.
- [ ] Privacy/data retention review.
- [ ] Accessibility and responsive testing.
- [ ] Backup/restore drill.
- [ ] Load/security testing.
- [ ] Production monitoring.

## Phase 8 — offline and resilience
- [x] Cash-only POS offline queue scoped by tenant and cashier.
- [x] Cash-only customer offline queue scoped by store.
- [x] Idempotent server-authoritative replay; no fabricated paid states.
- [x] 7-day POS and 24-hour public replay windows.
- [x] `orders.offline_created_at` provenance without changing payment state.
- [x] Local receipt refs, synced-order links, manual queue discard, and a local rejection log.
- [x] Offline/no-signal indicator with background Wi-Fi-off icon.
- [x] PWA service worker, offline shell, and app-shell precache.
- [ ] Airplane-mode E2E on Android/iOS for POS and customer ordering.
- [ ] Operator alerting for queues that repeatedly fail to sync.

## Phase 9 — in-app communications
- [x] Platform super admin announcements to tenant admins.
- [x] Tenant admin broadcasts to all staff of the same tenant.
- [x] Read receipts, audience scoping, and audit logging.
- [x] In-app only delivery; no email/WhatsApp claims.
- [ ] Broadcast pagination/retention review for long-running tenants.

## Phase 10 — withdrawals and auth email
- [x] Tenant withdrawal request with Rp50,000 minimum.
- [x] Pending withdrawals reserve available balance.
- [x] H+1 business-day target (weekends skipped).
- [x] Super-admin review, manual payout, and finance expense on paid.
- [ ] Public holiday calendar for H+1 withdrawal targets.
- [x] Resend SMTP setup documented for Supabase Auth.
- [ ] Configure Resend domain, DKIM/SPF, and test signup/invite/recovery delivery.
