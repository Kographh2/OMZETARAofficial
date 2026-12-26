-- Only trusted servers may invoke these routines. Public pages resolve the order token first.
create table public.queue_demo (
 tenant_id uuid primary key references public.tenants on delete cascade,
 enabled boolean not null, promo text not null check(length(promo)<=140)
);
create table public.queue_tickets (
 tenant_id uuid not null references public.tenants on delete cascade,
 order_id uuid primary key references public.orders on delete cascade,
 lane text not null, business_day date not null, num bigint not null,
 channel_id uuid not null default gen_random_uuid(),
 called_at timestamptz, finished boolean not null default false,
 unique(tenant_id,business_day,lane,num)
);
alter table public.queue_demo enable row level security;
alter table public.queue_tickets enable row level security;
revoke all on public.queue_demo,public.queue_tickets from public,anon,authenticated;
grant select on public.queue_demo to service_role;

create function public.queue_issue() returns trigger language plpgsql security definer set search_path='' as $$
declare d date := (new.created_at at time zone 'Asia/Jakarta')::date;
 l text := case when new.source='self_order' then 'O' else 'K' end;
begin
 if exists(select from public.queue_demo where tenant_id=new.tenant_id and enabled) then
   perform pg_advisory_xact_lock(hashtextextended(new.tenant_id::text||l,0));
   insert into public.queue_tickets(tenant_id,order_id,lane,business_day,num)
    select new.tenant_id,new.id,l,d,coalesce(max(num),0)+1 from public.queue_tickets
    where tenant_id=new.tenant_id and lane=l and (business_day=d or not finished);
 end if;
 return new;
end $$;
create trigger queue_issue after insert on public.orders for each row execute function public.queue_issue();

create function public.queue_config(p_actor uuid,p_tenant uuid,p_enabled boolean,p_promo text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.tenant_memberships where tenant_id=p_tenant and user_id=p_actor and is_active and role='tenant_admin')
 then raise exception 'FORBIDDEN'; end if;
 insert into public.queue_demo values(p_tenant,p_enabled,p_promo)
 on conflict(tenant_id) do update set enabled=excluded.enabled,promo=excluded.promo;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
 values(p_actor,p_tenant,'queue.settings','tenant',p_tenant);
end $$;

create function public.queue_control(p_actor uuid,p_tenant uuid,p_branch uuid,p_id uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select from public.tenant_memberships where tenant_id=p_tenant and is_active and user_id=p_actor)
 or exists(select from public.staff_profiles where tenant_id=p_tenant and user_id=p_actor and (not is_active or (branch_id is not null and branch_id is distinct from p_branch)))
 or (p_branch is not null and not exists(select from public.branches where id=p_branch and tenant_id=p_tenant and is_active))
 then raise exception 'FORBIDDEN'; end if;
 if not exists(select from public.queue_demo where tenant_id=p_tenant and enabled) then return null; end if;
 if p_action in ('call','finish') then
   update public.queue_tickets q set called_at=clock_timestamp(),finished=p_action='finish'
    from public.orders o where q.tenant_id=p_tenant and q.order_id=p_id and o.id=q.order_id and o.tenant_id=p_tenant
    and not q.finished and o.status not in ('completed','cancelled')
    and (o.source='self_order' or (o.created_by=p_actor and o.branch_id is not distinct from p_branch));
   if not found then raise exception 'INVALID_TICKET'; end if;
   insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
    values(p_actor,p_tenant,'queue.'||p_action,'order',p_id);
 end if;
 select jsonb_build_object('promo',d.promo,'store',t.name,'slug',case when t.ordering_enabled and s.accept_orders then t.slug end,
 'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',q.order_id,'number',q.lane||q.num,'order',o.order_number,'called',q.called_at,'status',o.status)
 order by q.called_at desc nulls last,o.created_at,q.num)
 from public.queue_tickets q join public.orders o on o.id=q.order_id and o.tenant_id=q.tenant_id
 where q.tenant_id=p_tenant and not q.finished and o.status not in ('completed','cancelled')
 and (o.source='self_order' or (o.created_by=p_actor and o.branch_id is not distinct from p_branch))),'[]'::jsonb))
 into result from public.queue_demo d join public.tenants t on t.id=d.tenant_id
 left join public.tenant_settings s on s.tenant_id=t.id where d.tenant_id=p_tenant and d.enabled and t.status='active';
 return result;
end $$;

create function public.queue_progress(p_tenant uuid,p_order uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('channel',q.channel_id,'number',q.lane||q.num,'called',q.called_at,'finished',q.finished,
 'ahead',(select count(*) from public.queue_tickets a join public.orders o on o.id=a.order_id and o.tenant_id=a.tenant_id
 where a.tenant_id=q.tenant_id and a.lane='O' and (a.business_day,a.num)<(q.business_day,q.num)
 and not a.finished and a.called_at is null and o.status not in ('completed','cancelled')))
 from public.queue_tickets q join public.queue_demo d using(tenant_id)
 where q.tenant_id=p_tenant and q.order_id=p_order and q.lane='O' and d.enabled
$$;
revoke all on function public.queue_issue(),public.queue_config(uuid,uuid,boolean,text),public.queue_control(uuid,uuid,uuid,uuid,text),public.queue_progress(uuid,uuid) from public,anon,authenticated;
grant execute on function public.queue_config(uuid,uuid,boolean,text),public.queue_control(uuid,uuid,uuid,uuid,text),public.queue_progress(uuid,uuid) to service_role;

-- Expose only the public fields to a previously paired screen.
create function public.queue_monitor(p_viewer text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m record; board jsonb;
begin
 select * into m from public.qris_live_monitors where viewer_hash=p_viewer and payment_id is null and pulse_at>now()-interval '15 seconds';
 if not found then return null; end if;
 board:=public.queue_control(m.actor_id,m.tenant_id,m.branch_id,null,'read');
 if board is null then return null; end if;
 return jsonb_set(board,'{tickets}',coalesce((select jsonb_agg(jsonb_build_object('number',item->'number','called',item->'called') order by n)
 from jsonb_array_elements(board->'tickets') with ordinality as rows(item,n)),'[]'::jsonb));
end $$;
revoke all on function public.queue_monitor(text) from public,anon,authenticated;
grant execute on function public.queue_monitor(text) to service_role;

-- Only a wake-up message. Clients always fetch status again using the private order link.
create function public.queue_wake() returns trigger language plpgsql security definer set search_path='' as $$
declare channel uuid;
begin
 if tg_table_name='orders' then
  if new.source<>'self_order' then return new; end if;
  select q.channel_id into channel from public.queue_tickets q join public.queue_demo d using(tenant_id)
   where q.order_id=new.id and q.tenant_id=new.tenant_id and d.enabled;
 else
  if new.lane<>'O' then return new; end if;
  channel:=new.channel_id;
 end if;
 if channel is not null and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
  perform realtime.send('{}'::jsonb,'refresh','queue-'||channel::text,false);
 end if;
 return new;
exception when others then
 -- Realtime outages must never prevent a payment or status transition.
 return new;
end $$;
revoke all on function public.queue_wake() from public,anon,authenticated;
create trigger queue_order_notify after update of status,paid_at on public.orders
 for each row execute function public.queue_wake();
create trigger queue_ticket_notify after update of called_at,finished on public.queue_tickets
 for each row execute function public.queue_wake();
create index queue_open on public.queue_tickets(tenant_id,lane,business_day,num) where not finished;
