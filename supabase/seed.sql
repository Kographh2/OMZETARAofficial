-- OMZETARA development seed data.
-- Prices below are the documented launch hypotheses, stored as editable data.
-- They are NOT hardcoded in the application; change them in the super admin UI.

insert into public.plans
  (code, name, description, price_idr, duration_days, trial_days, max_branches, max_cashiers, max_products, features, is_active, is_public, sort_order)
values
  ('starter', 'Starter', 'Untuk warung dan usaha satu outlet yang baru mulai.', 79000, 30, 90, 1, 2, 100,
    '{"self_order": true, "reports": "basic", "scanner": true}'::jsonb, true, true, 1),
  ('growth', 'Growth', 'Untuk toko yang makin ramai dan butuh laporan lebih lengkap.', 149000, 30, 90, 1, 5, 1000,
    '{"self_order": true, "reports": "standard", "scanner": true}'::jsonb, true, true, 2),
  ('business', 'Business', 'Untuk usaha dengan beberapa cabang dan tim kasir.', 249000, 30, 90, 3, 15, 5000,
    '{"self_order": true, "reports": "advanced", "scanner": true, "branches": true}'::jsonb, true, true, 3),
  ('enterprise', 'Enterprise', 'Kebutuhan khusus, kuota besar, dan pendampingan onboarding.', 0, 30, 90, null, null, null,
    '{"self_order": true, "reports": "advanced", "scanner": true, "custom_quote": true}'::jsonb, true, true, 4)
on conflict (code) do nothing;

insert into public.promotions (code, name, bonus_days, starts_at, ends_at, is_active, max_redemptions)
values ('BONUS2', 'Bonus 2 bulan pembelian pertama', 60, now() - interval '1 day', null, true, null)
on conflict (code) do nothing;

insert into public.platform_settings
  (id, trial_days, grace_days, bonus_days, bonus_enabled)
values (1, 90, 7, 60, true)
on conflict (id) do nothing;
