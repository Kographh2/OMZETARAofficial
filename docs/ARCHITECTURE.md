# Architecture Blueprint

## Recommended stack
- Next.js App Router + TypeScript strict.
- Supabase PostgreSQL, Auth, Storage, Realtime.
- Tailwind CSS and a small component system.
- Zod validation.
- PDF and XLSX export libraries selected after bundle/security review.
- PWA manifest/service worker for scanner.
- Deploy web app with wildcard DNS and TLS for configured subdomains.

## Application boundaries
Use one codebase initially, with route groups and host-aware routing:
- Marketing routes.
- Product marketing routes.
- Authenticated application routes.
- Public order routes.
- Scanner routes.
Keep payment adapter and privileged service operations server-only.

## Tenant resolution
For `/order/[slug]`:
1. Normalize slug.
2. Query active tenant by unique slug.
3. Check tenant status, license policy, ordering enabled, and store hours.
4. Return only public store profile and public available products.
5. Never return admin-only fields.
6. Apply rate limiting and abuse controls.

## Tenant authorization
- Authenticated user has membership row for tenant.
- Every query uses tenant membership and RLS.
- Tenant admin can manage own tenant.
- Cashier has restricted permissions.
- Platform super admin is separate and all privileged access is audited.
- Do not use client-supplied tenant_id as proof of access.

## Suggested route layout
- `app/(marketing)/page.tsx`
- `app/(product)/...`
- `app/(auth)/login/page.tsx`
- `app/(app)/...`
- `app/order/[slug]/...`
- `app/scanner/...`
- `app/api/...`

## Domain routing
Use host-aware middleware or deployment rewrites:
- Root domain `/`: marketing.
- Product host: product pages.
- POS host: app pages.
- Scanner host: scanner pages.
- Root domain `/order/{slug}`: public ordering.
Never show a tenant menu at root `/`.
For local development, support path prefixes or documented host entries.

## Data flow
Browser -> Next.js server actions/route handlers -> Supabase.
Realtime used for order updates, queue, device status, and scanner messages.
Payment provider requests originate server-side only.
Webhook endpoint validates signature, persists event idempotently, updates payment/order in transaction, then emits realtime event.

## Financial records
Use append-only ledger pattern:
- Source business event creates ledger entry.
- Corrections create reversal/adjustment entries.
- Do not silently overwrite posted financial history.
- Separate tenant ledger from platform ledger.
- Reconcile provider reference and settlement records.

## Storage
Tenant paths: `tenants/{tenant_id}/brand/...`, `tenants/{tenant_id}/products/...`, `tenants/{tenant_id}/fonts/...`.
Use storage policies tied to tenant membership.
Public assets may be read publicly only if intentionally published.
Never place secrets in storage.

## Reliability
- Idempotency for order creation/payment initiation/webhooks.
- Retry-safe background jobs.
- Database constraints for unique slug/order number/provider event.
- Observability with request IDs and redacted logs.
- Backups and restore drills.
- Graceful provider outage state; do not falsely mark paid.
