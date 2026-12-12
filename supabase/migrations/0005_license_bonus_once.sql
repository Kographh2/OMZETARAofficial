-- Enforce one promotional bonus per tenant, even under concurrent activations.
create unique index if not exists licenses_one_bonus_per_tenant_uidx
  on public.licenses (tenant_id)
  where bonus_days > 0;
