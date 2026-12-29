begin;
create table public.channel_maintenance (
 singleton boolean primary key default true check(singleton),
 qris boolean not null default false, va boolean not null default false, retail boolean not null default false,
 revision uuid not null default gen_random_uuid()
);
insert into public.channel_maintenance default values;
alter table public.channel_maintenance enable row level security;
revoke all on public.channel_maintenance from public,anon,authenticated,service_role;
grant select on public.channel_maintenance to service_role;
create function public.set_channel_maintenance(actor uuid,rev uuid,q boolean,v boolean,r boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.platform_admins where user_id=actor and role='platform_super_admin') then raise insufficient_privilege;end if;
 update public.channel_maintenance set qris=q,va=v,retail=r,revision=gen_random_uuid() where revision=rev;
 if not found then raise exception 'STALE';end if;
 insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(actor,'payments.maintenance','channel_maintenance',rev::text,jsonb_build_object('qris',q,'va',v,'retail',r));
end $$;
create table public.receipt_feedback(
 order_id uuid primary key references public.orders(id) on delete cascade,
 tenant_id uuid not null references public.tenants(id),
 ticket uuid unique not null default gen_random_uuid(),
 rating smallint check(rating between 1 and 5),message text check(length(message)<=500),answered_at timestamptz,
 expires_at timestamptz not null
);
alter table public.receipt_feedback enable row level security;
revoke all on public.receipt_feedback from public,anon,authenticated,service_role;
grant select on public.receipt_feedback to service_role;
grant select(order_id,tenant_id,rating,message,answered_at) on public.receipt_feedback to authenticated;
create policy feedback_admin on public.receipt_feedback for select to authenticated using(answered_at is not null and exists(select from public.tenant_memberships m where m.tenant_id=receipt_feedback.tenant_id and m.user_id=auth.uid() and m.is_active and m.role='tenant_admin'));
create or replace view public.earned_sales as
 select s.*,o.order_number,o.paid_at,o.source,o.branch_id,o.created_by
 from public.point_sales s join public.orders o on o.id=s.order_id and o.tenant_id=s.tenant_id
 where o.paid_at is not null and o.refunded_at is null and o.status<>'cancelled'
 and exists(select from public.payments p where p.tenant_id=o.tenant_id and p.order_id=o.id and p.status='paid'
 and p.payment_method in ('cash','qris','transfer','va') and coalesce(p.metadata->>'environment','')<>'sandbox'
 and coalesce(p.metadata->'va'->>'live','true')='true');
create function public.receipt_info(t uuid,actor uuid,branch uuid,op text,oid uuid,pass text,settings jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare info jsonb; o public.orders; k uuid;
begin
 if op is distinct from 'receipt' then raise insufficient_privilege;end if;
 select * into strict o from public.orders where tenant_id=t and id=oid and paid_at is not null and refunded_at is null and status<>'cancelled' and (branch is null or branch_id=branch);
 if not exists(select from public.tenant_memberships where tenant_id=t and user_id=actor and is_active and role in ('tenant_admin','cashier')) then raise insufficient_privilege;end if;
 if exists(select from public.earned_sales where order_id=oid and tenant_id=t) then
 info:=public.point_staff(t,actor,branch,op,oid,pass,settings);
 else info:='{"enabled":false}'::jsonb;end if;
 if exists(select from public.tenant_memberships m join public.staff_profiles p using(tenant_id,user_id) where m.tenant_id=t and m.user_id=actor and m.role='cashier' and (not p.is_active or (p.branch_id is not null and p.branch_id is distinct from o.branch_id))) then raise insufficient_privilege;end if;
 if o.paid_at>now()-interval '7 days' then
 insert into public.receipt_feedback(order_id,tenant_id,expires_at) values(oid,t,o.paid_at+interval '7 days') on conflict(order_id) do nothing;
 select ticket into k from public.receipt_feedback where order_id=oid and tenant_id=t;
 end if;
 return info||jsonb_build_object('survey',k,'slug',(select slug from public.tenants where id=t));
end $$;
create function public.answer_feedback(k uuid,stars integer,note text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if stars is null or stars not between 1 and 5 then return false;end if;
 update public.receipt_feedback f set rating=stars,message=trim(note),answered_at=now()
 where ticket=k and answered_at is null and expires_at>now() and exists(select from public.orders o where o.id=f.order_id and o.tenant_id=f.tenant_id and o.paid_at is not null and o.refunded_at is null and o.status<>'cancelled');
 return found;
end $$;
revoke all on function public.set_channel_maintenance(uuid,uuid,boolean,boolean,boolean),public.receipt_info(uuid,uuid,uuid,text,uuid,text,jsonb),public.answer_feedback(uuid,integer,text) from public,authenticated,anon;
grant execute on function public.set_channel_maintenance(uuid,uuid,boolean,boolean,boolean),public.receipt_info(uuid,uuid,uuid,text,uuid,text,jsonb),public.answer_feedback(uuid,integer,text) to service_role;
commit;
