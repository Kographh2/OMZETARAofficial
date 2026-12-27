begin;
alter table public.queue_demo add column playlist text[] not null default '{}' check(cardinality(playlist)<=8);
create function public.queue_config_playlist(p_actor uuid,p_tenant uuid,p_enabled boolean,p_playlist text[],p_expected text[])
returns void language plpgsql security definer set search_path='' as $$
declare existing text[];
begin
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text,0));
 select case when cardinality(playlist)>0 then playlist when promo<>'' then array[promo] else '{}' end
 into existing from public.queue_demo where tenant_id=p_tenant for update;
 if coalesce(existing,'{}') is distinct from p_expected then raise exception 'STALE_PLAYLIST'; end if;
 perform public.queue_config(p_actor,p_tenant,p_enabled,coalesce(p_playlist[1],''));
 update public.queue_demo set playlist=p_playlist where tenant_id=p_tenant;
end $$;
revoke all on function public.queue_config_playlist(uuid,uuid,boolean,text[],text[]) from public,anon,authenticated;
grant execute on function public.queue_config_playlist(uuid,uuid,boolean,text[],text[]) to service_role;

create or replace function public.queue_control(p_actor uuid,p_tenant uuid,p_branch uuid,p_id uuid,p_action text)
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
 select jsonb_build_object('promo',d.promo,'playlist',d.playlist,'store',t.name,'slug',case when t.ordering_enabled and s.accept_orders then t.slug end,
 'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',q.order_id,'number',q.lane||q.num,'order',o.order_number,'called',q.called_at,'status',o.status)
 order by q.called_at desc nulls last,o.created_at,q.num)
 from public.queue_tickets q join public.orders o on o.id=q.order_id and o.tenant_id=q.tenant_id
 where q.tenant_id=p_tenant and not q.finished and o.status not in ('completed','cancelled')
 and (o.source='self_order' or (o.created_by=p_actor and o.branch_id is not distinct from p_branch))),'[]'::jsonb))
 into result from public.queue_demo d join public.tenants t on t.id=d.tenant_id
 left join public.tenant_settings s on s.tenant_id=t.id where d.tenant_id=p_tenant and d.enabled and t.status='active';
 return result;
end $$;

commit;

