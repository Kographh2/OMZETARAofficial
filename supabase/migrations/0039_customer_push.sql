begin;
create extension if not exists pg_net;
create table public.customer_push_config(
 singleton boolean primary key default true check(singleton),
 public_key text not null, secret_id uuid not null, origin text not null
);
create table public.customer_push(
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.tenants on delete cascade,
 order_id uuid not null references public.orders on delete cascade, device text not null, subscription jsonb not null,
 expires_at timestamptz not null default now()+interval '48 hours',
 unique(order_id,device)
);
create table public.customer_push_jobs(
 id uuid primary key default gen_random_uuid(), registration uuid not null references public.customer_push on delete cascade,
 event_name text not null, expires_at timestamptz not null default now()+interval '5 minutes'
);
alter table public.customer_push_config enable row level security;
alter table public.customer_push enable row level security;
alter table public.customer_push_jobs enable row level security;
revoke all on public.customer_push_config,public.customer_push,public.customer_push_jobs from public,anon,authenticated,service_role;
grant select on public.customer_push_config to service_role;
grant delete,select on public.customer_push to service_role;
create function public.init_customer_push(pub text,priv text,base text) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
 perform pg_advisory_xact_lock(6023141);
 select public_key into result from public.customer_push_config;
 if result is null then
  if base !~ '^https://[a-z0-9.-]+$' then raise exception 'HTTPS_REQUIRED';end if;
  insert into public.customer_push_config(public_key,secret_id,origin) values(pub,vault.create_secret(priv),base);
  result:=pub;
 end if;
 return result;
end $$;
create function public.register_customer_push(shop text,receipt uuid,device_id text,sub jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare sale public.orders;
begin
 select o.* into sale from public.orders o join public.tenants t on t.id=o.tenant_id
 where t.slug=shop and o.public_token=receipt and o.source='self_order' and o.status not in ('completed','cancelled')
 and o.created_at>now()-interval '48 hours' for update of o;
 if not found then return false;end if;
 delete from public.customer_push where expires_at<=now();
 delete from public.customer_push_jobs where expires_at<=now();
 if (select count(*) from public.customer_push where order_id=sale.id and device<>device_id)>=5 then return false;end if;
 insert into public.customer_push(tenant_id,order_id,device,subscription,expires_at)
 values(sale.tenant_id,sale.id,device_id,sub,sale.created_at+interval '48 hours')
 on conflict(order_id,device) do update set subscription=excluded.subscription;
 return true;
end $$;
create function public.queue_customer_push() returns trigger language plpgsql security definer set search_path='' as $$
declare topic text; oid uuid; base text; job uuid; reg uuid;
begin
 if tg_table_name='orders' then
  if new.source<>'self_order' then return new;end if;
  oid:=new.id;
  if new.status is distinct from old.status and new.status in ('ready','completed','cancelled') then topic:=new.status::text;
  elsif new.paid_at is not null and old.paid_at is null then topic:='paid';end if;
 else
  oid:=new.order_id;
  if new.finished and not old.finished then topic:='finished';
  elsif new.called_at is distinct from old.called_at and new.called_at is not null then topic:='called';end if;
 end if;
 if topic is null then return new;end if;
 select origin into base from public.customer_push_config;
 if base is null then return new;end if;
 for reg in select id from public.customer_push where order_id=oid and tenant_id=new.tenant_id and expires_at>now() loop
  insert into public.customer_push_jobs(registration,event_name) values(reg,topic) returning id into job;
  perform net.http_post(url:=base||'/api/customer-push/send',headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('job',job),timeout_milliseconds:=15000);
 end loop;
 return new;
exception when others then
 -- Notification transport must never roll back a payment.
 raise warning 'Customer push scheduling failed (%)',sqlstate;
 return new;
end $$;
create trigger order_customer_push after update of status,paid_at on public.orders for each row execute function public.queue_customer_push();
create trigger call_customer_push after update of called_at,finished on public.queue_tickets for each row execute function public.queue_customer_push();
create function public.take_customer_push(job uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.customer_push_jobs;
begin
 delete from public.customer_push_jobs where id=job and expires_at>now() returning * into j;
 if not found then return null;end if;
 return (select jsonb_build_object('registration',s.id,'subscription',s.subscription,'event',j.event_name,
 'slug',t.slug,'token',o.public_token,'number',q.num,'publicKey',c.public_key,'privateKey',v.decrypted_secret,'origin',c.origin)
 from public.customer_push s join public.orders o on o.id=s.order_id and o.tenant_id=s.tenant_id
 join public.tenants t on t.id=o.tenant_id left join public.queue_tickets q on q.order_id=o.id and q.tenant_id=t.id
 cross join public.customer_push_config c join vault.decrypted_secrets v on v.id=c.secret_id
 where s.id=j.registration and s.expires_at>now() and o.source='self_order');
end $$;
revoke all on function public.queue_customer_push(),public.init_customer_push(text,text,text),public.register_customer_push(text,uuid,text,jsonb),public.take_customer_push(uuid) from public,anon,authenticated;
grant execute on function public.init_customer_push(text,text,text),public.register_customer_push(text,uuid,text,jsonb),public.take_customer_push(uuid) to service_role;
commit;
