# Routes and Domain Matrix

| Host | Path | Purpose | Access |
|---|---|---|---|
| root | `/` | OMZETARA marketing home | Public |
| root | `/order/[slug]` | Tenant self-ordering | Public, active tenant only |
| root | `/terms` | Terms | Public |
| root | `/privacy` | Privacy | Public |
| product | `/` | Product landing | Public |
| product | `/pricing` | Plans | Public |
| product | `/features` | Features | Public |
| product | `/faq` | FAQ | Public |
| pos | `/login` | Sign in | Public |
| pos | `/dashboard` | Role-aware dashboard | Authenticated |
| pos | `/pos` | Cashier register | Cashier/admin |
| pos | `/orders/[id]?display=1` | Customer-facing order, QRIS/cash QR | Cashier/admin |
| pos | `/devices` | Scanner and customer-display pairing | Tenant admin |
| pos | `/settings` | Store, cash geofence, customer display | Tenant admin |
| pos | `/super-admin/*` | Platform management | Super admin only |
| scanner | `/` | Scanner landing | Public |
| scanner | `/scanner` | Paired scanner | Paired device |
| scanner | `/scanner/pair/[token]` | Pair scanner or display | One-time token |
| scanner | `/display` | Paired customer display | Paired display device |
| api | `/health`, `/health/live`, `/health/ready` | API health/readiness (JSON) | Public |
| api | `/v1/*` | Backend API (Fastify, dijalankan sebagai route handler Next) | Bearer token / API key |

Root domain must not show a tenant menu at `/`, even if the browser previously visited a store.
