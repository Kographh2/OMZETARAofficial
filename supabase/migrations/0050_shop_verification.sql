begin;
-- Only new applications enter automatic review. Existing decisions are preserved.
create table public.shop_review_policy(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default true, revision uuid not null default gen_random_uuid()
);
insert into public.shop_review_policy default values;
create table public.shop_verifications(
 store uuid primary key references public.shop_stores on delete cascade,
 submitted timestamptz not null default now(),
 next_check timestamptz not null default now()+interval '20 seconds',
 decision text not null default 'pending' check(decision in ('pending','manual','approved','automatic','held')),
 checked_at timestamptz
);
create index shop_waiting_review on public.shop_verifications(next_check) where decision='pending';
alter table public.shop_review_policy enable row level security;
alter table public.shop_verifications enable row level security;
revoke all on shop_review_policy,shop_verifications from public,anon,authenticated,service_role;
insert into shop_verifications(store,decision) select id,case when approved then 'approved' else 'manual' end from shop_stores;

create function public.shop_review_due(only_owner uuid default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare entry record; eligible uuid; automatic boolean;
begin
 select enabled into automatic from shop_review_policy where singleton for share;
 for entry in
 select s.id,s.owner_id,v.submitted from shop_verifications v join shop_stores s on s.id=v.store
 where v.decision='pending' and not s.approved and v.next_check<=now() and (only_owner is null or s.owner_id=only_owner)
 order by v.next_check limit 50 for update of s skip locked
 loop
 perform 1 from shop_verifications where store=entry.id and decision='pending' for update;
 if not found then continue;end if;
 eligible:=null;
 if automatic and entry.submitted>=now()-interval '5 minutes' then
 select t.id into eligible from tenants t
 join tenant_memberships m on m.tenant_id=t.id and m.user_id=t.owner_user_id and m.role='tenant_admin' and m.is_active
 join shop_accounts u on u.id=t.owner_user_id and not u.blocked
 join auth.users h on h.id=u.id and h.email_confirmed_at is not null and lower(h.email)=lower(u.email)
 join licenses l on l.tenant_id=t.id
 where t.owner_user_id=entry.owner_id and t.status='active'
 and l.status='active' and l.amount_idr>0 and l.paid_period_start<=now() and l.paid_period_end>now() and l.expires_at>now()
 and ( (l.source='manual_payment' and exists(select from platform_admins p where p.user_id=l.activated_by and p.role='platform_super_admin'))
 or (l.source='online' and exists(select from billing_orders x join billing_events ev on ev.invoice=x.id and ev.partner=x.partner
 where x.id::text=l.payment_reference and x.tenant_id=t.id and x.plan_id=l.plan_id and x.amount=l.amount_idr
 and x.live and x.state='paid' and x.paid_at is not null and x.channel<>'FREE')) )
 and not exists(select from shop_issuers i where i.tenant_id=entry.id and (not i.active or i.merchant<>t.id))
 and not exists(select from shop_intents i where i.tenant_id=entry.id and i.status in ('review','reversed'))
 and not exists(select from tenants other where other.owner_user_id=t.owner_user_id and other.status='active' and other.id<>t.id)
 order by l.paid_period_end desc limit 1 for share of t,m,u,l;
 end if;
 if eligible is not null then
 update shop_stores set approved=true where id=entry.id and not approved;
 update shop_verifications set decision='automatic',checked_at=now() where store=entry.id;
 insert into audit_logs(tenant_id,action,target_type,target_id,metadata_redacted)
 values(eligible,'shop.auto_approved','omzeshop',entry.id::text,jsonb_build_object('submitted',entry.submitted));
 elsif not automatic or entry.submitted<=now()-interval '5 minutes' then
 update shop_verifications set decision='manual',checked_at=now() where store=entry.id;
 else
 update shop_verifications set next_check=least(now()+interval '30 seconds',submitted+interval '5 minutes'),checked_at=now() where store=entry.id;
 end if;
 end loop;
end $$;
revoke all on function shop_review_due(uuid) from public,anon,authenticated,service_role;

alter function shop_run_v1(uuid,text,jsonb) rename to shop_run_before_review;
revoke all on function shop_run_before_review(uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.shop_run_v1(a uuid,op text,p jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid; target uuid;
begin
 if op in ('reviewPolicy','holdReview','approve') and not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 if op='reviewPolicy' then
 update shop_review_policy set enabled=(p->>'enabled')::boolean,revision=gen_random_uuid()
 where revision=(p->>'revision')::uuid returning revision into result;
 if not found then raise exception 'STALE';end if;
 if not (p->>'enabled')::boolean then update shop_verifications set decision='manual',checked_at=now() where decision='pending';end if;
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted) values(a,'shop.review_policy','omzeshop',result::text,jsonb_build_object('enabled',p->'enabled'));
 return result;
 end if;
 if op='holdReview' then
 target:=(p->>'id')::uuid;
 perform 1 from shop_stores where id=target and not approved for update;
 if not found then raise exception 'STALE';end if;
 update shop_verifications set decision='held',checked_at=now() where store=target;
 insert into audit_logs(actor_user_id,action,target_type,target_id) values(a,'shop.review_hold','omzeshop',target::text);
 return target;
 end if;
 if op='store' and exists(select from shop_stores where owner_id=a and not approved) then raise exception 'VERIFYING';end if;
 if op in ('product','ship','withdraw') then
 perform 1 from shop_stores where owner_id=a and approved for share;
 if not found then raise exception 'VERIFYING';end if;
 end if;
 result:=shop_run_before_review(a,op,p);
 if op='store' then
 insert into shop_verifications(store,decision) values(result,case when (select enabled from shop_review_policy) then 'pending' else 'manual' end)
 on conflict(store) do update set submitted=now(),decision='manual',checked_at=null;
 elsif op='approve' then
 update shop_verifications set decision=case when (p->>'enabled')::boolean then 'approved' else 'held' end,checked_at=now() where store=result;
 end if;
 return result;
end $$;

alter function shop_state_v1(uuid,boolean) rename to shop_state_before_review;
revoke all on function shop_state_before_review(uuid,boolean) from public,anon,authenticated,service_role;
create function public.shop_state_v1(a uuid,staff boolean default false) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
 if staff and not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 if staff then perform shop_review_due(null);
 elsif a is not null then perform shop_review_due(a);end if;
 result:=shop_state_before_review(a,staff);
 if staff then
 result:=result||jsonb_build_object('reviewPolicy',(select jsonb_build_object('enabled',enabled,'revision',revision) from shop_review_policy),
 'decisions',(select jsonb_object_agg(store,decision) from shop_verifications));
 end if;
 return result;
end $$;
revoke all on function shop_run_v1(uuid,text,jsonb),shop_state_v1(uuid,boolean) from public,anon,authenticated;
grant execute on function shop_run_v1(uuid,text,jsonb),shop_state_v1(uuid,boolean) to service_role;
-- Supabase Cron is optional. The authenticated seller and staff status reads also check due applications.
do $$
begin
 if exists(select from pg_extension where extname='pg_cron') then
 perform cron.schedule('omzeshop-verification','* * * * *','select public.shop_review_due(null)');
 end if;
end $$;
commit;
