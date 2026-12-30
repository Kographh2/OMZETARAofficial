begin;
create table public.receiver_release (
 digest text primary key check(digest ~ '^[a-f0-9]{64}$'),
 content text not null check(length(content) between 1000 and 1500000)
);
alter table public.receiver_release enable row level security;
revoke all on public.receiver_release from public,anon,authenticated,service_role;
grant select on public.receiver_release to service_role;
create function public.publish_receiver(a uuid,h text,encoded text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 if encode(sha256(decode(encoded,'base64')),'hex')<>h then raise invalid_parameter_value;end if;
 insert into public.receiver_release values(h,encoded) on conflict do nothing;
 insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(a,'receiver.publish','release',h,'{}');
end $$;
revoke all on function public.publish_receiver(uuid,text,text) from public,anon,authenticated;
grant execute on function public.publish_receiver(uuid,text,text) to service_role;
create table public.private_receiver(
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 granted boolean not null default false, personal boolean not null default false,
 payload text check(length(payload)<=2048), merchant text, partner text unique, secret_id uuid,
 pairing text unique, expires timestamptz, device text unique, seen timestamptz,
 revision uuid not null default gen_random_uuid()
);
create table public.receiver_signals(
 tenant_id uuid references public.private_receiver on delete cascade,
 event_id text, source text not null, amount bigint check(amount between 1 and 1000000000),
 received timestamptz default now(),primary key(tenant_id,event_id)
);
alter table public.private_receiver enable row level security;
alter table public.receiver_signals enable row level security;
revoke all on public.private_receiver,public.receiver_signals from public,anon,authenticated,service_role;
grant select on public.private_receiver,public.receiver_signals to service_role;
create index receiver_recent on public.receiver_signals(tenant_id,received desc);
-- A partner ID must belong to one settlement route across both registries.
create function public.guard_receiver_partner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.partner is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(new.partner,43));
 if (tg_table_name='merchant_channels' and exists(select from public.private_receiver where partner=new.partner))
 or (tg_table_name='private_receiver' and exists(select from public.merchant_channels where partner=new.partner))
 then raise unique_violation; end if;
 return new;
end $$;
revoke all on function public.guard_receiver_partner() from public,anon,authenticated;
create trigger receiver_partner before insert or update of partner on public.private_receiver for each row execute function public.guard_receiver_partner();
create trigger channel_partner before insert or update of partner on public.merchant_channels for each row execute function public.guard_receiver_partner();
alter table public.platform_settings add column receiver_since timestamptz;
update public.platform_settings set receiver_since=now() where maintenance_mode or maintenance_app;
create function public.receiver_timer() returns trigger language plpgsql set search_path='' as $$
begin
 new.receiver_since:=case when new.maintenance_mode or new.maintenance_app then coalesce(old.receiver_since,now()) end;
 return new;
end $$;
create trigger receiver_timer before update of maintenance_mode,maintenance_app on public.platform_settings
for each row execute function public.receiver_timer();

create function public.receiver_admin(a uuid,t uuid,op text,expected uuid,details jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare r public.private_receiver; sid uuid;
begin
 if op in ('allow','deny','approve') then
  if not exists(select from public.platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 elsif not exists(select from public.tenant_memberships where user_id=a and tenant_id=t and role='tenant_admin' and is_active) then raise insufficient_privilege;end if;
 perform 1 from public.tenants where id=t for update;
 select * into r from public.private_receiver where tenant_id=t for update;
 if expected is distinct from r.revision then raise exception 'STALE'; end if;
 if op='allow' then
  insert into public.private_receiver(tenant_id,granted) values(t,true) on conflict(tenant_id) do update set granted=true;
 elsif not coalesce(r.granted,false) then raise insufficient_privilege;
 elsif op='deny' then
  update public.private_receiver set granted=false,personal=false,pairing=null,device=null,seen=null where tenant_id=t;
 elsif op='qr' and not r.personal and r.partner is null and length(details->>'payload') between 40 and 2048 then
  update public.private_receiver set payload=details->>'payload',merchant=details->>'merchant' where tenant_id=t;
 elsif op='approve' and r.payload is not null and r.partner is null and length(details->>'key')>100 and length(details->>'partner')>1 then
  if exists(select from public.merchant_channels where partner=details->>'partner') then raise exception 'USED';end if;
  sid:=vault.create_secret(details->>'key');
  update public.private_receiver set partner=details->>'partner',secret_id=sid where tenant_id=t;
 elsif op='pair' and details->>'digest' ~ '^[0-9a-f]{64}$' then
  update public.private_receiver set pairing=details->>'digest',expires=now()+interval '5 minutes' where tenant_id=t;
 elsif op='unlink' then
  update public.private_receiver set pairing=null,device=null,seen=null,personal=false where tenant_id=t;
 elsif op='personal' and r.partner is not null and r.device is not null and r.seen>now()-interval '90 seconds'
 and exists(select from public.merchant_channels where tenant_id=t and allow_qris)
 and exists(select from public.platform_settings where id=1 and receiver_since is null) then
  update public.private_receiver set personal=true where tenant_id=t;
 elsif op='default' then
  update public.private_receiver set personal=false where tenant_id=t;
 else raise exception 'NOT_READY';end if;
 update public.private_receiver set revision=gen_random_uuid() where tenant_id=t;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(a,t,'receiver.'||op,'receiver',t::text,'{}');
end $$;

create function public.receiver_device(op text,digest text,details jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.private_receiver; since_at timestamptz; newest uuid; msg text;
begin
 if digest is null or digest !~ '^[0-9a-f]{64}$' then raise insufficient_privilege;end if;
 if op='pair' and details->>'token' ~ '^[0-9a-f]{64}$' then
  update public.private_receiver set device=details->>'token',pairing=null,expires=null,seen=now(),revision=gen_random_uuid()
  where granted and pairing=digest and expires>now() returning * into r;
 else
  select * into r from public.private_receiver where granted and device=digest for update;
 end if;
 if r.tenant_id is null or not exists(select from public.tenants where id=r.tenant_id and status in ('active','grace_period')) then raise insufficient_privilege;end if;
 select receiver_since,maintenance_message into since_at,msg from public.platform_settings where id=1;
 if op='rotate' and since_at is not null and r.personal then
  update public.private_receiver set personal=false,revision=gen_random_uuid() where tenant_id=r.tenant_id;
  r.personal:=false;
 elsif op='signal' and since_at is null then
  insert into public.receiver_signals(tenant_id,event_id,source,amount)
  values(r.tenant_id,details->>'event',details->>'source',(details->>'amount')::bigint)
  on conflict do nothing;
  delete from public.receiver_signals where tenant_id=r.tenant_id and received<now()-interval '7 days';
 end if;
 if op in ('rotate','pair') then
 insert into public.audit_logs(tenant_id,action,target_type,target_id,metadata_redacted)
 values(r.tenant_id,'receiver.device.'||op,'receiver',r.tenant_id::text,'{}');
 end if;
 update public.private_receiver set seen=now() where tenant_id=r.tenant_id;
 select p.id into newest from public.payments p where p.tenant_id=r.tenant_id and p.status='paid' and p.metadata->>'personal'='true'
 and p.provider='binderpay' and p.payment_method='qris' and p.metadata->>'environment'='production'
 and exists(select from public.payment_webhook_events e where e.provider=p.provider and e.provider_reference=p.provider_reference and e.processing_status='processed'
 and e.redacted_payload->>'result' in ('PAID','ALREADY_PAID') and e.redacted_payload->>'amount_idr'=p.metadata->>'paid_amount_idr')
 and p.paid_at>now()-interval '2 minutes' order by p.paid_at desc,p.id desc limit 1;
 return jsonb_build_object('store',(select name from public.tenants where id=r.tenant_id),
 'maintenance',since_at is not null,'message',case when since_at is not null then msg else '' end,
 'seconds',case when since_at is not null and r.personal then greatest(0,ceil(30-extract(epoch from now()-since_at))) else 0 end,
 'personal',r.personal and (since_at is null or since_at>now()-interval '30 seconds'),'last',newest);
end $$;

-- Existing branch entitlement and channel maintenance still govern the two mutually exclusive QRIS routes.
alter function public.payment_channels(uuid,uuid,boolean) rename to standard_channels;
revoke all on function public.standard_channels(uuid,uuid,boolean) from service_role;
create function public.payment_channels(t uuid,b uuid,with_key boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
 select public.standard_channels(t,b,with_key) || coalesce((
 select jsonb_build_object('personal_partner',r.partner,'personal_secret',case when with_key then
 (select decrypted_secret from vault.decrypted_secrets where id=r.secret_id) end)
 from public.private_receiver r join public.platform_settings s on s.id=1
 where b is not null and r.tenant_id=t and r.granted and r.personal and r.partner is not null
 and (s.receiver_since is null or s.receiver_since>now()-interval '30 seconds')
 ),'{}'::jsonb)
$$;
revoke all on function public.payment_channels(uuid,uuid,boolean),public.receiver_admin(uuid,uuid,text,uuid,jsonb),public.receiver_device(text,text,jsonb) from public,authenticated,anon;
grant execute on function public.payment_channels(uuid,uuid,boolean),public.receiver_admin(uuid,uuid,text,uuid,jsonb),public.receiver_device(text,text,jsonb) to service_role;
create or replace view public.verified_digital_orders as
 select o.tenant_id,o.id, p.amount_idr, o.platform_fee_idr,
 case when p.payment_method='va' then greatest(0,x.amount+x.fee-x.expected)
 else greatest(0,p.amount_idr+(p.metadata#>>'{qris,fee_amount_idr}')::bigint-(p.metadata#>>'{qris,provider_amount_idr}')::bigint) end as fee
 from public.orders o
 join public.merchant_channels m on m.tenant_id=o.tenant_id and m.use_main
 join public.payments p on p.tenant_id=o.tenant_id and p.order_id=o.id
 left join public.billing_orders x on x.tenant_id=p.tenant_id and x.order_id=o.id and p.provider_reference='OMV'||x.id::text and p.payment_method='va'
 where p.metadata->>'personal' is distinct from 'true' and o.paid_at is not null and o.refunded_at is null and o.status<>'cancelled'
 and p.provider='binderpay' and p.status='paid' and p.paid_at is not null and p.amount_idr>0
 and p.amount_idr+p.cash_portion_idr=o.total_idr
 and not exists(select from public.payments d where d.tenant_id=o.tenant_id and d.order_id=o.id and d.id<>p.id and d.status in ('paid','refunded') and d.payment_method in ('qris','va'))
 and ((p.payment_method='va' and x.live and x.state='paid' and x.paid_at is not null and x.amount=p.amount_idr
 and x.fee>=0 and x.expected between x.amount and x.amount+x.fee and p.cash_portion_idr=0
 and x.expected::text=p.metadata->>'paid_amount_idr' and exists(select from public.billing_events e where e.invoice=x.id and e.partner=x.partner))
 or (p.payment_method='qris' and p.metadata->>'environment'='production'
 and p.metadata#>>'{qris,fee_amount_idr}' ~ '^[0-9]{1,15}$'
 and p.metadata#>>'{qris,provider_amount_idr}' ~ '^[0-9]{1,15}$'
 and p.metadata#>>'{qris,provider_amount_idr}'=p.metadata->>'paid_amount_idr'
 and exists(select from public.payment_webhook_events e where e.provider='binderpay'
 and e.provider_reference=p.provider_reference and e.provider_event_id=p.metadata->>'event_id'
 and e.processing_status='processed' and e.redacted_payload->>'result' in ('PAID','ALREADY_PAID')
 and e.redacted_payload->>'amount_idr'=p.metadata->>'paid_amount_idr')));
commit;
