# Security, Roles, and Governance

## Role matrix

| Capability | Platform Super Admin | Tenant Admin | Cashier |
|---|---:|---:|---:|
| Manage all tenants | Yes | No | No |
| Manage plans/licenses | Yes | No | No |
| View platform finance | Yes | No | No |
| Manage own store | Support/audited | Yes | Limited |
| Manage products | Support/audited | Yes | Permission-based |
| Manage staff | Platform controls | Own tenant | No |
| Create orders | No/optional test | Yes | Yes |
| View own tenant reports | Audited support | Yes | Limited |
| View other tenant data | Restricted/audited | No | No |
| Pair scanner | Support | Yes | Assigned register |
| Suspend tenant | Yes, reason required | No | No |

## Required controls
- Supabase RLS on every tenant-owned table.
- Membership and role checks on server.
- Super admin 2FA.
- Audit log for role changes, exports, tenant suspension, license actions, and financial adjustments.
- Reason required for block/suspend.
- Appeal/support path.
- No hard deletion of financial ledger entries.
- Session revocation on suspension or password reset.
- Rate limiting and bot protection.
- Secure upload handling.
- CSP and security headers.
- Data minimization and retention policy.
- Regular access review.

## Suspension states
- `active`
- `past_due`
- `grace_period`
- `read_only`
- `suspended`
- `blocked`
- `closed`

Blocking should not silently destroy tenant data. Define export, retention, appeal, and lawful deletion workflow.
