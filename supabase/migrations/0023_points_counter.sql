-- OMZETARA. All RPCs below are restricted to trusted servers.
create table public.point_programs(
 tenant_id uuid primary key references public.tenants on delete cascade,
 enabled boolean not null default false, rupiah_per_point int not null check(rupiah_per_point between 1 and 100000000)
);
create table public.point_rewards(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants on delete cascade,
 title text not null check(length(trim(title)) between 2 and 80),cost int not null check(cost between 1 and 10000000),
 active boolean not null default true,unique(tenant_id,id)
);
create table public.point_members(
 tenant_id uuid not null references public.tenants on delete cascade,id uuid primary key default gen_random_uuid(),
 user_id uuid references auth.users on delete cascade, created_at timestamptz not null default now(),
 unique(tenant_id,id),unique(tenant_id,user_id)
);
create table public.point_devices(
 tenant_id uuid not null, device_hash text primary key check(length(device_hash)=64),member_id uuid not null,
 consent_at timestamptz not null default now(),expires_at timestamptz not null,
 foreign key(tenant_id,member_id) references public.point_members(tenant_id,id) on delete cascade
);
create table public.point_sales(
 tenant_id uuid not null references public.tenants on delete cascade,order_id uuid primary key references public.orders on delete cascade,
 member_id uuid, points bigint not null check(points>=0),receipt_code uuid unique,
 foreign key(tenant_id,member_id) references public.point_members(tenant_id,id) on delete cascade
);
create index point_sales_member on public.point_sales(tenant_id,member_id);
create table public.point_passes(
 tenant_id uuid not null,member_id uuid not null,code text primary key,reward_id uuid,
 expires_at timestamptz not null default now()+interval '5 minutes',
 foreign key(tenant_id,member_id) references public.point_members(tenant_id,id) on delete cascade,
 foreign key(tenant_id,reward_id) references public.point_rewards(tenant_id,id)
);
create table public.point_redemptions(
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,member_id uuid not null,
 title text not null,cost int not null,actor uuid not null,created_at timestamptz not null default now(),
 foreign key(tenant_id,member_id) references public.point_members(tenant_id,id) on delete cascade
);
create index point_redemption_member on public.point_redemptions(tenant_id,member_id);
create table public.counter_orders(
 tenant_id uuid not null references public.tenants on delete cascade, order_id uuid primary key references public.orders on delete cascade,
 verified_by uuid, verified_at timestamptz
);
do $$
declare n text;
begin
 foreach n in array array['point_programs','point_rewards','point_members','point_devices','point_sales','point_passes','point_redemptions','counter_orders'] loop
  execute format('alter table public.%I enable row level security',n);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',n);
 end loop;
end $$;
grant select on public.point_programs,public.point_rewards,public.counter_orders to service_role;

-- Freeze the earning rate when an order is placed. Payment remains the source of truth.
create function public.point_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.point_sales(tenant_id,order_id,points,receipt_code)
 select new.tenant_id,new.id,new.total_idr/rupiah_per_point,case when new.source='pos' then gen_random_uuid() end
 from public.point_programs where tenant_id=new.tenant_id and enabled;
 return new;
end $$;
create trigger point_snapshot after insert on public.orders for each row execute function public.point_snapshot();

create view public.earned_sales with (security_invoker=true) as
 select s.*,o.order_number,o.paid_at,o.source,o.branch_id,o.created_by
 from public.point_sales s join public.orders o on o.id=s.order_id and o.tenant_id=s.tenant_id
 where o.paid_at is not null and o.refunded_at is null and o.status<>'cancelled'
 and exists(select from public.payments p where p.tenant_id=o.tenant_id and p.order_id=o.id and p.status='paid'
  and p.payment_method in ('cash','qris','transfer') and coalesce(p.metadata->>'environment','')<>'sandbox');
revoke all on public.earned_sales from public,anon,authenticated,service_role;

create function public.point_balance(t uuid,m uuid) returns bigint language sql stable set search_path='' as $$
 select (coalesce((select sum(points) from public.earned_sales where tenant_id=t and member_id=m),0)
 -coalesce((select sum(cost) from public.point_redemptions where tenant_id=t and member_id=m),0))::bigint
$$;

create function public.customer_checkout(p_tenant uuid,p_input jsonb,p_device text,p_counter boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; oid uuid; m uuid;
begin
 if p_device is not null then
  select member_id into m from public.point_devices where device_hash=p_device and tenant_id=p_tenant and expires_at>now() for share;
 end if;
 result:=public.create_order(p_tenant,null,'self_order',p_input->>'orderType',p_input->>'customerName',
  p_input->>'customerContact',p_input->>'notes',p_input->'items',null,null,null,p_input->>'idempotencyKey',null,null,null);
 oid:=(result->>'order_id')::uuid;
 if not coalesce((result->>'replayed')::boolean,false) then
   if p_counter then insert into public.counter_orders(tenant_id,order_id) values(p_tenant,oid); end if;
   if m is not null then
    update public.point_sales set member_id=m where tenant_id=p_tenant and order_id=oid and member_id is null;
   end if;
 elsif p_counter is distinct from exists(select from public.counter_orders where tenant_id=p_tenant and order_id=oid)
 then raise exception 'METHOD_CONFLICT'; end if;
 return result;
end $$;

create function public.point_customer(t uuid,op text,h text,new_hash text,account_id uuid,claim_id uuid,reward uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m uuid; dest uuid; linked uuid; prog public.point_programs; amount bigint; pass text; result jsonb; rotated boolean:=false;
begin
 select * into prog from public.point_programs where tenant_id=t;
 if op='logout' then delete from public.point_devices where tenant_id=t and device_hash=h; return '{}'::jsonb; end if;
 if prog.enabled is not true then return jsonb_build_object('enabled',false); end if;
 select member_id into m from public.point_devices where tenant_id=t and device_hash=h and expires_at>now() for update;
 if m is not null then
   select user_id into linked from public.point_members where tenant_id=t and id=m for update;
 end if;
 if op='enroll' and m is null then
  rotated:=true;
  insert into public.point_members(tenant_id) values(t) returning id into m;
  insert into public.point_devices values(t,new_hash,m,now(),now()+interval '365 days');
 elsif op='login' then
  rotated:=true;
  if account_id is null or (linked is not null and linked<>account_id) then raise exception 'ACCOUNT_CONFLICT'; end if;
  insert into public.point_members(tenant_id,user_id) values(t,account_id)
   on conflict(tenant_id,user_id) do update set user_id=excluded.user_id returning id into dest;
  if m is not null and m<>dest then
    update public.point_sales set member_id=dest where tenant_id=t and member_id=m;
    update public.point_redemptions set member_id=dest where tenant_id=t and member_id=m;
    delete from public.point_members where tenant_id=t and id=m and user_id is null;
  end if;
  delete from public.point_devices where tenant_id=t and device_hash=h;
  insert into public.point_devices values(t,new_hash,dest,now(),now()+interval '30 days');
  m:=dest;linked:=account_id;
 elsif op<>'read' and m is null then raise exception 'CONSENT_REQUIRED';
 end if;
 if op='claim' then
  update public.point_sales s set member_id=m,receipt_code=null
    from public.earned_sales e where e.tenant_id=t and e.order_id=s.order_id and e.source='pos'
    and e.paid_at>now()-interval '7 days' and s.tenant_id=t and s.member_id is null and s.receipt_code=claim_id
    returning s.points into amount;
  if not found then raise exception 'CLAIM_INVALID'; end if;
 end if;
 if op='pass' then
   if reward is not null and not exists(select from public.point_rewards where tenant_id=t and id=reward and active
    and cost<=public.point_balance(t,m)) then raise exception 'NOT_ENOUGH'; end if;
   delete from public.point_passes where tenant_id=t and member_id=m;
   pass:=case when reward is null then 'P' else 'R' end||upper(substr(replace(gen_random_uuid()::text,'-',''),1,11));
   insert into public.point_passes(tenant_id,member_id,code,reward_id) values(t,m,pass,reward);
 end if;
 select jsonb_build_object('enabled',true,'rotated',rotated,'member',m is not null,'linked',linked is not null,'rate',prog.rupiah_per_point,
 'balance',public.point_balance(t,m),'credited',amount,'pass',pass,'expires',case when pass is not null then now()+interval '5 minutes' end,
 'rewards',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'cost',cost) order by cost) from public.point_rewards where tenant_id=t and active),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(x) from (
  select * from (select order_number as label,points as delta,paid_at as at from public.earned_sales where tenant_id=t and member_id=m
  union all select title,-cost,created_at from public.point_redemptions where tenant_id=t and member_id=m) a order by at desc limit 12) x),'[]'::jsonb))
 into result;
 return result;
end $$;

create function public.point_staff(t uuid,actor uuid,branch uuid,op text,oid uuid,pass text,settings jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text; s public.earned_sales; p public.point_passes; r public.point_rewards; store_slug text; owner_id uuid;
begin
 select role::text into role_name from public.tenant_memberships where tenant_id=t and user_id=actor and is_active;
 if role_name is null or role_name not in ('tenant_admin','cashier') then raise exception 'DENIED'; end if;
 if branch is not null and not exists(select from public.branches where tenant_id=t and id=branch and is_active) then raise exception 'DENIED'; end if;
 if role_name='cashier' and exists(select from public.staff_profiles where tenant_id=t and user_id=actor
   and (not is_active or (branch is not null and branch_id is not null and branch_id<>branch))) then raise exception 'DENIED'; end if;
 if op in ('config','add','remove') then
  if role_name<>'tenant_admin' then raise exception 'DENIED'; end if;
  if op='config' then
   insert into public.point_programs values(t,(settings->>'enabled')::boolean,(settings->>'rate')::int)
    on conflict(tenant_id) do update set enabled=excluded.enabled,rupiah_per_point=excluded.rupiah_per_point;
  elsif op='add' then
   insert into public.point_rewards(tenant_id,title,cost) values(t,settings->>'title',(settings->>'cost')::int);
  else update public.point_rewards set active=false where tenant_id=t and id=(settings->>'id')::uuid;
  end if;
  insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id) values(actor,t,'points.'||op,'tenant',t::text);
  return jsonb_build_object('ok',true);
 end if;
 if not exists(select from public.point_programs where tenant_id=t and enabled) then return jsonb_build_object('enabled',false); end if;
 if op in ('receipt','attach') then
   select * into s from public.earned_sales where tenant_id=t and order_id=oid;
   if not found or (branch is not null and branch is distinct from s.branch_id)
     or (role_name='cashier' and exists(select from public.staff_profiles where tenant_id=t and user_id=actor
       and branch_id is not null and branch_id is distinct from s.branch_id)) then raise exception 'DENIED'; end if;
   if op='receipt' then
     select slug into store_slug from public.tenants where id=t;
     return jsonb_build_object('enabled',true,'slug',store_slug,'points',s.points,'credited',s.member_id is not null,
       'claim',case when s.source='pos' and s.member_id is null and s.paid_at>now()-interval '7 days' then s.receipt_code end);
   end if;
 end if;
 select member_id into owner_id from public.point_passes where tenant_id=t and code=pass;
 perform 1 from public.point_members where tenant_id=t and id=owner_id for update;
 select * into p from public.point_passes where tenant_id=t and code=pass and member_id=owner_id and expires_at>now() for update;
 if not found then raise exception 'PASS_INVALID'; end if;
 if op='attach' and p.reward_id is null then
   update public.point_sales set member_id=p.member_id,receipt_code=null where tenant_id=t and order_id=oid and member_id is null
    and s.source='pos' and s.paid_at>now()-interval '7 days';
   if not found then raise exception 'CLAIM_INVALID'; end if;
 elsif op in ('preview','redeem') and p.reward_id is not null then
   select * into r from public.point_rewards where tenant_id=t and id=p.reward_id and active for share;
   if not found or public.point_balance(t,p.member_id)<r.cost then raise exception 'NOT_ENOUGH'; end if;
   if op='preview' then return jsonb_build_object('title',r.title,'cost',r.cost); end if;
   insert into public.point_redemptions(tenant_id,member_id,title,cost,actor) values(t,p.member_id,r.title,r.cost,actor);
 else raise exception 'PASS_INVALID'; end if;
 delete from public.point_passes where tenant_id=t and code=pass;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id)
 values(actor,t,'points.'||op,'points',coalesce(oid,r.id)::text);
 return jsonb_build_object('ok',true,'title',r.title,'points',s.points);
end $$;

-- The counter QR is issued by the existing payment adapter only after matching.
create function public.match_counter_order(t uuid,actor uuid,branch uuid,num text,op text,expected uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.orders; role_name text; next_status text; c public.counter_orders; d text:=to_char(now() at time zone 'Asia/Jakarta','MMDD');
begin
 select role::text into role_name from public.tenant_memberships where tenant_id=t and user_id=actor and is_active;
 if role_name is null or role_name not in ('tenant_admin','cashier') or
 (branch is not null and not exists(select from public.branches where tenant_id=t and id=branch and is_active))
 then raise exception 'DENIED'; end if;
 select * into o from public.orders where tenant_id=t and order_number=num and source='self_order' for update;
 if not found or (branch is not null and o.branch_id is not null and branch<>o.branch_id)
 or (expected is not null and expected<>o.id) or o.status='cancelled' or o.refunded_at is not null then raise exception 'INVALID_ORDER'; end if;
 if role_name='cashier' and exists(select from public.staff_profiles where tenant_id=t and user_id=actor
  and (not is_active or (branch_id is not null and branch_id is distinct from coalesce(branch,o.branch_id)))) then raise exception 'DENIED'; end if;
 select * into c from public.counter_orders where tenant_id=t and order_id=o.id;
 if not found then raise exception 'INVALID_ORDER'; end if;
 if op='advance:'||o.status::text then
  if o.paid_at is null or not exists(select from public.payments where tenant_id=t and order_id=o.id and status='paid' and payment_method='qris') then raise exception 'NOT_PAID'; end if;
  next_status:=case o.status when 'pending' then 'accepted' when 'accepted' then 'preparing' when 'preparing' then 'ready' when 'ready' then 'completed' end;
  if next_status is null or expected is null then raise exception 'INVALID_ORDER'; end if;
  perform public.transition_order_status(t,o.id,actor,role_name,next_status,null);
  return jsonb_build_object('status',next_status);
 end if;
 if op not in ('lookup','match') then raise exception 'STALE_ORDER'; end if;
 if not (d between '1223' and '1227' or d='1231' or d between '0101' and '0103') then raise exception 'WINDOW_CLOSED'; end if;
 if op='match' then
  if expected is null or o.paid_at is not null or o.status='completed' then raise exception 'INVALID_ORDER'; end if;
  if o.branch_id is null and branch is not null then update public.orders set branch_id=branch where tenant_id=t and id=o.id; end if;
  update public.counter_orders set verified_at=now(),verified_by=actor where tenant_id=t and order_id=o.id;
  insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id) values(actor,t,'counter.matched','order',o.id::text);
 end if;
 return jsonb_build_object('id',o.id,'number',o.order_number,'name',o.customer_name,'total',o.total_idr,'paid',o.paid_at is not null,
 'status',o.status,'items',(select jsonb_agg(jsonb_build_object('name',product_name_snapshot,'qty',quantity,'total',line_total_idr)) from public.order_items where tenant_id=t and order_id=o.id));
end $$;
revoke all on function public.point_snapshot(),public.point_balance(uuid,uuid),public.customer_checkout(uuid,jsonb,text,boolean),public.point_customer(uuid,text,text,text,uuid,uuid,uuid),public.point_staff(uuid,uuid,uuid,text,uuid,text,jsonb),public.match_counter_order(uuid,uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.customer_checkout(uuid,jsonb,text,boolean),public.point_customer(uuid,text,text,text,uuid,uuid,uuid),public.point_staff(uuid,uuid,uuid,text,uuid,text,jsonb),public.match_counter_order(uuid,uuid,uuid,text,text,uuid) to service_role;

-- Protect all status paths, including other cashier clients.
create function public.guard_counter_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.source='self_order' and old.paid_at is null and new.status not in ('pending','cancelled')
 and exists(select from public.counter_orders where tenant_id=old.tenant_id and order_id=old.id)
 then raise exception 'NOT_PAID'; end if;
 return new;
end $$;
revoke all on function public.guard_counter_status() from public,anon,authenticated;
create trigger guard_counter_status before update of status on public.orders for each row execute function public.guard_counter_status();
