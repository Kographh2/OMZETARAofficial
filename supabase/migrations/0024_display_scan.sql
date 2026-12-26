-- OMZETARA | apply after 0023
alter table public.counter_orders add column phone boolean not null default false;
alter table public.queue_demo drop constraint queue_demo_promo_check,
 add constraint queue_demo_promo_check check(length(promo)<=1024);
create table public.display_scans(
 monitor uuid primary key, ticket uuid unique not null default gen_random_uuid(),
 tenant_id uuid not null references public.tenants on delete cascade,
 kind text not null check(kind in ('order','member','reward')),
 result text, expires timestamptz not null default now()+interval '60 seconds'
);
alter table public.display_scans enable row level security;
revoke all on public.display_scans from public,anon,authenticated,service_role;

create function public.display_control(t uuid,b uuid,a uuid,device text,mid uuid,action text,kind_in text,key_in uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.display_scans;
begin
 if not exists(select from public.qris_monitors m join public.qris_live_monitors l on l.id=m.id
 join public.pos_installations i on i.id=m.installation_id
 where m.tenant_id=t and m.branch_id=b and m.actor_id=a and m.id=mid and i.token_hash=device
 and m.viewer_hash is not null and m.purpose='qris' and (m.payment_id is null or (public.qris_monitor_read(m.viewer_hash)->>'state'='paid' and kind_in in ('member','reward'))) and m.pulse_at>now()-interval '15 seconds')
 then raise exception 'MONITOR_INACTIVE'; end if;
 if action='start' then
  delete from public.display_scans where expires<=now();
  insert into public.display_scans(monitor,tenant_id,kind) values(mid,t,kind_in)
   on conflict(monitor) do update set ticket=excluded.ticket,kind=excluded.kind,result=null,expires=excluded.expires returning * into s;
 else
  select * into s from public.display_scans where monitor=mid and tenant_id=t and ticket=key_in and expires>now() for update;
  if not found then raise exception 'EXPIRED'; end if;
  if s.result is not null or action='cancel' then delete from public.display_scans where ticket=s.ticket; end if;
 end if;
 return jsonb_build_object('ticket',s.ticket,'result',s.result);
end $$;

create function public.display_viewer(v text,k uuid,val text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.display_scans;
begin
 select d.* into s from public.display_scans d join public.qris_monitors m on m.id=d.monitor and m.tenant_id=d.tenant_id
 join public.qris_live_monitors l on l.id=m.id where m.viewer_hash=v and m.purpose='qris' and (m.payment_id is null or (public.qris_monitor_read(m.viewer_hash)->>'state'='paid' and d.kind in ('member','reward')))
 and m.pulse_at>now()-interval '15 seconds' and d.expires>now() and d.result is null for update of d;
 if not found then return null; end if;
 if k is null then return jsonb_build_object('ticket',s.ticket,'kind',s.kind); end if;
 if k<>s.ticket or val is null or not (case s.kind when 'member' then val ~ '^P[A-F0-9]{11}$'
 when 'reward' then val ~ '^R[A-F0-9]{11}$' else val ~ '^OMZ:ORDER:[A-Za-z0-9/_-]{1,100}$' end) then return null; end if;
 update public.display_scans set result=val where ticket=k;
 return jsonb_build_object('ok',true);
end $$;
create function public.counter_confirm(t uuid,b uuid,a uuid,num text,expected uuid,show_phone boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare payload jsonb;
begin
 payload:=public.match_counter_order(t,a,b,num,'match',expected);
 update public.counter_orders set phone=show_phone where tenant_id=t and order_id=expected;
 return payload;
end $$;
revoke all on function public.display_control(uuid,uuid,uuid,text,uuid,text,text,uuid),public.display_viewer(text,uuid,text),public.counter_confirm(uuid,uuid,uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.display_control(uuid,uuid,uuid,text,uuid,text,text,uuid),public.display_viewer(text,uuid,text),public.counter_confirm(uuid,uuid,uuid,text,uuid,boolean) to service_role;
