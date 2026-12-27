-- Preserve the pack ratio alongside the legacy rounded unit price.
alter table public.raw_material_prices
  add column pack_qty numeric(12,3) not null default 1 check(pack_qty>0),
  add column pack_idr bigint check(pack_idr between 1 and 999999999999);
create unique index materials_recipe_key on public.raw_materials(tenant_id,id);
create view public.ingredients with (security_invoker=true) as
 select m.tenant_id,m.id,m.name,m.unit,coalesce(p.pack_qty,1) pack_qty,
   coalesce(p.pack_idr,p.price_idr,0) pack_idr
 from public.raw_materials m left join lateral (
   select * from public.raw_material_prices p where p.tenant_id=m.tenant_id and p.raw_material_id=m.id
   and p.unit=m.unit order by p.created_at desc,p.id limit 1
 ) p on true;
grant select on public.ingredients to authenticated;

create table public.material_receipts (
  tenant_id uuid not null, id uuid not null, ingredient_id uuid not null,
  qty numeric(12,3) not null check(qty>0),
  created_at timestamptz not null default now(),
  primary key(tenant_id,id),
  foreign key(tenant_id,ingredient_id) references public.raw_materials(tenant_id,id)
);
create table public.material_usage (
  tenant_id uuid not null, order_id uuid not null references public.orders on delete cascade,
  ingredient_id uuid not null, qty numeric not null check(qty>0),
  primary key(tenant_id,order_id,ingredient_id),
  foreign key(tenant_id,ingredient_id) references public.raw_materials(tenant_id,id)
);
create unique index products_recipe_key on public.products(tenant_id,id);
create table public.recipe_items (
  tenant_id uuid not null,
  product_id uuid not null,
  ingredient_id uuid not null,
  qty numeric(12,3) not null check(qty > 0),
  primary key(tenant_id,product_id,ingredient_id),
  foreign key(tenant_id,product_id) references public.products(tenant_id,id) on delete cascade,
  foreign key(tenant_id,ingredient_id) references public.raw_materials(tenant_id,id)
);
create table public.operating_expenses (
  tenant_id uuid not null references public.tenants on delete cascade,
  id uuid not null,
  spent_on date not null,
  description text not null check(length(trim(description)) between 1 and 120),
  amount_idr bigint not null check(amount_idr between 1 and 999999999999),
  primary key(tenant_id,id)
);
create index operating_expenses_date on public.operating_expenses(tenant_id,spent_on);
create table public.sale_material_costs (
  tenant_id uuid not null references public.tenants on delete cascade,
  item_id uuid not null references public.order_items on delete cascade,
  cost_idr numeric not null check(cost_idr >= 0),
  primary key(tenant_id,item_id)
);

do $$
declare tbl text;
begin
  foreach tbl in array array['material_receipts','material_usage','recipe_items','operating_expenses','sale_material_costs'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on public.%I from public,anon,authenticated',tbl);
    execute format('grant select on public.%I to authenticated',tbl);
    execute format('create policy admin_read on public.%I for select to authenticated using (public.is_tenant_admin(tenant_id))',tbl);
  end loop;
end $$;

-- Server action checks license and derives both IDs from the authenticated session.
create function public.record_operation(t uuid,actor uuid,op text,d jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare target uuid := (d->>'id')::uuid;
begin
  if not exists(select from public.tenant_memberships where tenant_id=t and user_id=actor
    and is_active and role='tenant_admin') then raise exception 'DENIED'; end if;
  case op
    when 'ingredient' then
      insert into public.raw_materials(tenant_id,id,name,unit)
        values(t,target,d->>'name',d->>'unit')
        on conflict(tenant_id,id) do update set name=excluded.name where raw_materials.unit=excluded.unit;
      if not found then raise exception 'UNIT_CHANGED'; end if;
      insert into public.raw_material_prices(tenant_id,raw_material_id,unit,price_idr,pack_qty,pack_idr)
        values(t,target,d->>'unit',round((d->>'amount')::numeric/(d->>'qty')::numeric),
          (d->>'qty')::numeric,(d->>'amount')::bigint);
      if (d->>'stock')::numeric > 0 then
        insert into public.material_receipts(tenant_id,id,ingredient_id,qty)
          values(t,target,target,(d->>'stock')::numeric);
      end if;
    when 'restock' then
      insert into public.material_receipts(tenant_id,id,ingredient_id,qty)
        values(t,target,(d->>'ingredient')::uuid,(d->>'qty')::numeric);
    when 'recipe' then
      insert into public.recipe_items values(t,target,(d->>'ingredient')::uuid,(d->>'qty')::numeric)
        on conflict(tenant_id,product_id,ingredient_id) do update set qty=excluded.qty;
    when 'remove' then
      delete from public.recipe_items where tenant_id=t and product_id=target and ingredient_id=(d->>'ingredient')::uuid;
      if not found then raise exception 'MISSING'; end if;
    when 'expense' then
      insert into public.operating_expenses values(t,target,(d->>'date')::date,d->>'name',(d->>'amount')::bigint);
    else raise exception 'INVALID';
  end case;
  insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
    values(actor,t,'operations.'||op,case when op in ('recipe','remove') then 'product' else op end,target,
      jsonb_build_object('ingredient',d->>'ingredient','amount',d->>'amount','qty',d->>'qty','stock',d->>'stock'));
end $$;
revoke all on function public.record_operation(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.record_operation(uuid,uuid,text,jsonb) to service_role;

create view public.recipe_costs with (security_invoker=true) as
  select r.tenant_id,r.product_id,case when min(i.pack_idr)>0 then sum(r.qty*i.pack_idr/i.pack_qty) end as unit_cost
  from public.recipe_items r join public.ingredients i on i.tenant_id=r.tenant_id and i.id=r.ingredient_id
  group by r.tenant_id,r.product_id;
grant select on public.recipe_costs to authenticated;

create view public.operational_sales with (security_invoker=true) as
  select o.tenant_id,o.id,o.paid_at,o.total_idr,o.tax_idr,o.platform_fee_idr
  from public.orders o where o.paid_at is not null and o.status <> 'cancelled' and o.refunded_at is null
    and exists(select from public.payments p where p.tenant_id=o.tenant_id and p.order_id=o.id
      and p.status='paid' and p.payment_method in ('cash','qris','transfer')
      and p.provider not ilike '%mock%' and p.provider not ilike '%sandbox%'
      and coalesce(p.metadata->>'environment','') <> 'sandbox')
    and not exists(select from public.payments p where p.tenant_id=o.tenant_id and p.order_id=o.id and p.status='refunded');
grant select on public.operational_sales to authenticated;

-- Quantities cannot be reinterpreted after a recipe or stock entry is recorded.
create function public.check_material_unit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.material_receipts where tenant_id=old.tenant_id and ingredient_id=old.id)
 or exists(select from public.material_usage where tenant_id=old.tenant_id and ingredient_id=old.id)
 or exists(select from public.recipe_items where tenant_id=old.tenant_id and ingredient_id=old.id)
 then raise exception 'MATERIAL_UNIT_IN_USE'; end if;
 return new;
end $$;
create trigger check_material_unit before update of unit on public.raw_materials
 for each row when (new.unit is distinct from old.unit) execute function public.check_material_unit();

create function public.capture_material_costs() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and old.paid_at is not null then return new; end if;
  insert into public.material_usage
    select l.tenant_id,l.order_id,r.ingredient_id,sum(l.quantity*r.qty)
    from public.order_items l join public.recipe_items r using(tenant_id,product_id)
    where l.tenant_id=new.tenant_id and l.order_id=new.id
    group by l.tenant_id,l.order_id,r.ingredient_id on conflict do nothing;
  insert into public.sale_material_costs
    select l.tenant_id,l.id,round(l.quantity*coalesce(c.unit_cost,nullif(p.cost_idr,0)))
    from public.order_items l join public.products p on p.id=l.product_id and p.tenant_id=l.tenant_id
    left join public.recipe_costs c on c.tenant_id=l.tenant_id and c.product_id=l.product_id
    where l.tenant_id=new.tenant_id and l.order_id=new.id
      and coalesce(c.unit_cost,nullif(p.cost_idr,0)) is not null
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.capture_material_costs() from public,anon,authenticated;
create trigger capture_material_costs after insert or update of paid_at on public.orders
  for each row when (new.paid_at is not null) execute function public.capture_material_costs();

create function public.operations_report(t uuid,first_day date,last_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
with paid as (
  select o.id,o.total_idr,o.tax_idr,o.platform_fee_idr from public.operational_sales o
  where o.tenant_id=t and o.paid_at >= (first_day::timestamp at time zone 'Asia/Jakarta')
    and o.paid_at < ((last_day+1)::timestamp at time zone 'Asia/Jakarta')
    ), lines as (
  select s.cost_idr,round(l.quantity*coalesce(c.unit_cost,nullif(p.cost_idr,0))) estimate
  from paid o left join public.order_items l on l.order_id=o.id and l.tenant_id=t
  left join public.products p on p.tenant_id=t and p.id=l.product_id
  left join public.sale_material_costs s on s.tenant_id=t and s.item_id=l.id
  left join public.recipe_costs c on c.tenant_id=t and c.product_id=l.product_id
), receipts as (
  select ingredient_id,sum(qty) received from public.material_receipts where tenant_id=t group by ingredient_id
), usage_totals as (
  -- Joining live payment eligibility reverses refunds/cancellations exactly once.
  select u.ingredient_id,sum(u.qty) used,
    coalesce(sum(u.qty) filter(where a.id is not null),0) period_used
  from public.material_usage u join public.operational_sales o on o.id=u.order_id and o.tenant_id=u.tenant_id
  left join paid a on a.id=u.order_id where u.tenant_id=t group by u.ingredient_id
), expenses as (
  select * from public.operating_expenses where tenant_id=t and spent_on between first_day and last_day
)
select jsonb_build_object(
  'sales',(select coalesce(sum(total_idr),0)::text from paid),
  'count',(select count(*) from paid),
  'tax',(select coalesce(sum(tax_idr),0)::text from paid),
  'fee',(select coalesce(sum(platform_fee_idr),0)::text from paid),
  'cost',(select coalesce(sum(coalesce(cost_idr,estimate)),0)::text from lines),
  'estimated',(select count(*) from lines where cost_idr is null and estimate is not null),
  'missing',(select count(*) from lines where cost_idr is null and estimate is null),
  'spent',(select coalesce(sum(amount_idr),0)::text from expenses),
  'expenses',coalesce((select jsonb_agg(jsonb_build_object('id',id,'date',spent_on,'name',description,'amount',amount_idr::text)
    order by spent_on desc,id) from expenses),'[]'),
  'products',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'cost',round(c.unit_cost)::text) order by p.name)
    from public.products p left join public.recipe_costs c on c.tenant_id=t and c.product_id=p.id where p.tenant_id=t),'[]'),
  'ingredients',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object(
    'stock',coalesce(b.received,0)-coalesce(u.used,0),'used',coalesce(u.period_used,0)) order by i.name)
    from public.ingredients i left join receipts b on b.ingredient_id=i.id
    left join usage_totals u on u.ingredient_id=i.id where i.tenant_id=t),'[]'),
  'recipes',coalesce((select jsonb_agg(to_jsonb(r) order by product_id,ingredient_id) from public.recipe_items r where tenant_id=t),'[]')
) where public.is_tenant_admin(t) and last_day-first_day between 0 and 366
$$;
revoke all on function public.operations_report(uuid,date,date) from public,anon;
grant execute on function public.operations_report(uuid,date,date) to authenticated;
