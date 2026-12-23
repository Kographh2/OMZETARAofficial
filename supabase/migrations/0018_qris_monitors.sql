-- Only the API service can operate a display. One replaceable lease per installation.
create table public.qris_monitors (
 installation_id uuid primary key references public.pos_installations on delete cascade,
 tenant_id uuid not null references public.tenants on delete cascade,
 branch_id uuid not null references public.branches on delete cascade,
 actor_id uuid not null references public.profiles on delete cascade,
 id uuid unique not null default gen_random_uuid(),
 challenge text unique not null,
 code_hash text,
 attempts int not null default 0,
 viewer_hash text unique,
 expires_at timestamptz not null,
 pulse_at timestamptz not null default now(),
 payment_id uuid references public.payments on delete set null,
 revision bigint not null default 0
);
alter table public.qris_monitors enable row level security;
revoke all on public.qris_monitors from public,anon,authenticated;
grant select,insert,update,delete on public.qris_monitors to service_role;

create view public.qris_live_monitors with (security_invoker=true) as
 select m.*,i.platform,b.name as store_name
 from public.qris_monitors m
 join public.pos_installations i on i.id=m.installation_id and i.tenant_id=m.tenant_id and i.branch_id=m.branch_id
 join public.pos_live_tokens l on l.token_hash=i.token_hash
 join public.branches b on b.id=m.branch_id and b.tenant_id=m.tenant_id
 join public.tenant_memberships u on u.user_id=m.actor_id and u.tenant_id=m.tenant_id and u.is_active
 left join public.staff_profiles s on s.tenant_id=m.tenant_id and s.user_id=m.actor_id
 join public.tenant_settings t on t.tenant_id=m.tenant_id and t.customer_display_enabled
 where m.expires_at>now() and m.pulse_at>now()-interval '45 seconds'
 and (s.id is null or (s.is_active and (s.branch_id is null or s.branch_id=m.branch_id)));
revoke all on public.qris_live_monitors from public,anon,authenticated;
grant select on public.qris_live_monitors to service_role;

create function public.qris_monitor_control(
 p_actor uuid,p_tenant uuid,p_branch uuid,p_device text,p_action text,
 p_id uuid,p_challenge text,p_code text,p_payment uuid,p_revision bigint
) returns jsonb language plpgsql set search_path='' as $$
declare inst uuid; m public.qris_monitors; event_name text;
begin
 select i.id into inst from public.pos_installations i
 join public.pos_live_tokens l on l.token_hash=i.token_hash
 join public.tenant_settings t on t.tenant_id=i.tenant_id and t.customer_display_enabled
 where i.token_hash=p_device and i.tenant_id=p_tenant and i.branch_id=p_branch;
 if inst is null then return jsonb_build_object('state','disabled'); end if;
 if p_action='start' then
   insert into public.qris_monitors(installation_id,tenant_id,branch_id,actor_id,challenge,code_hash,expires_at)
    values(inst,p_tenant,p_branch,p_actor,p_challenge,p_code,now()+interval '3 minutes')
    on conflict(installation_id) do update set id=excluded.id,actor_id=excluded.actor_id,
    challenge=excluded.challenge,code_hash=excluded.code_hash,attempts=0,viewer_hash=null,
    payment_id=null,revision=0,pulse_at=now(),expires_at=excluded.expires_at
    returning * into m;
   if not exists(select from public.qris_live_monitors where id=m.id) then raise exception 'Inactive cashier'; end if;
   event_name:='issued';
 elsif p_action='stop' then
   delete from public.qris_monitors where id=p_id and installation_id=inst and actor_id=p_actor returning * into m;
   if not found then return null; end if;
   event_name:='revoked';
 elsif p_action='sync' then
   if p_payment is not null and not exists (
    select from public.payments p join public.orders o on o.id=p.order_id and o.tenant_id=p.tenant_id
    where p.id=p_payment and p.tenant_id=p_tenant and o.branch_id=p_branch
    and p.provider='binderpay' and p.payment_method='qris' and p.metadata->>'desktop_qris'='true'
   ) then return null; end if;
   update public.qris_monitors set payment_id=p_payment,pulse_at=now(),revision=p_revision
   where id=p_id and actor_id=p_actor and installation_id=inst and revision<p_revision
    and expires_at>now() and pulse_at>now()-interval '45 seconds' returning * into m;
   if not found then return null; end if;
 else return null;
 end if;
 if event_name is not null then
   insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
   values(p_actor,p_tenant,'qris_monitor.'||event_name,'qris_monitor',m.id::text);
 end if;
 return jsonb_build_object('id',m.id,'state',case when p_action='stop' then 'closed'
  when m.viewer_hash is null then 'waiting' else 'paired' end,'expires',m.expires_at);
end $$;

create function public.qris_monitor_claim(p_challenge text,p_code text,p_viewer text)
returns text language plpgsql set search_path='' as $$
declare m public.qris_monitors; kind text;
begin
 select * into m from public.qris_monitors where challenge=p_challenge
   and viewer_hash is null and attempts<5 and expires_at>now() for update;
 if not found then return null; end if;
 select platform into kind from public.qris_live_monitors where id=m.id;
 if not found then return null; end if;
 if m.code_hash is null or m.code_hash is distinct from p_code then
   update public.qris_monitors set attempts=attempts+1,
     expires_at=case when attempts>=4 then now() else expires_at end where id=m.id;
   return null;
 end if;
 update public.qris_monitors set code_hash=null,viewer_hash=p_viewer,expires_at=now()+interval '8 hours' where id=m.id;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
 values(m.actor_id,m.tenant_id,'qris_monitor.claimed','qris_monitor',m.id::text);
 return kind;
end $$;

create function public.qris_monitor_read(p_viewer text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('store',m.store_name,'platform',m.platform) ||
 case
 when m.pulse_at<now()-interval '15 seconds' then jsonb_build_object('state','offline')
 when m.payment_id is null then jsonb_build_object('state','idle')
 when p.status='paid' and o.paid_at is not null and p.metadata->>'environment'='production'
  and o.status <> 'cancelled' then jsonb_build_object('state','paid')
 when p.status='awaiting_customer' and o.paid_at is null and o.status not in ('completed','cancelled')
  and p.metadata->>'environment' in ('sandbox','production')
  and (p.metadata#>>'{qris,expires_at}')::timestamptz>now()
  and (p.metadata#>>'{qris,provider_amount_idr}')::bigint>=o.total_idr
 then jsonb_build_object('state','qris','sandbox',p.metadata->>'environment'='sandbox',
  'content',p.metadata#>>'{qris,content}','expires',p.metadata#>>'{qris,expires_at}',
  'amount',(p.metadata#>>'{qris,provider_amount_idr}')::bigint)
 else jsonb_build_object('state','review') end
 from public.qris_live_monitors m
 left join public.payments p on p.id=m.payment_id and p.tenant_id=m.tenant_id
   and p.provider='binderpay' and p.payment_method='qris' and p.metadata->>'desktop_qris'='true'
 left join public.orders o on o.id=p.order_id and o.tenant_id=m.tenant_id and o.branch_id=m.branch_id and p.amount_idr=o.total_idr
 where m.viewer_hash=p_viewer
$$;
revoke all on function public.qris_monitor_control(uuid,uuid,uuid,text,text,uuid,text,text,uuid,bigint),
 public.qris_monitor_claim(text,text,text),public.qris_monitor_read(text) from public,anon,authenticated;
grant execute on function public.qris_monitor_control(uuid,uuid,uuid,text,text,uuid,text,text,uuid,bigint),
 public.qris_monitor_claim(text,text,text),public.qris_monitor_read(text) to service_role;
