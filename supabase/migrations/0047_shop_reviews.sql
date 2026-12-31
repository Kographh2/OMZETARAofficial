begin;
create table public.shop_reviews(
 tenant_id uuid not null references public.shop_stores,
 sale uuid not null references public.shop_orders,
 product uuid not null references public.shop_products,
 buyer uuid not null references public.shop_accounts,
 stars smallint not null check(stars between 1 and 5),
 body text not null check(length(body)<=400),
 created_at timestamptz not null default now(),
 primary key(sale,product)
);
create index shop_reviews_product on public.shop_reviews(product,created_at desc);
create index shop_reviews_buyer on public.shop_reviews(buyer);
alter table public.shop_reviews enable row level security;
revoke all on public.shop_reviews from public,anon,authenticated,service_role;

create function public.shop_rate(a uuid, invoice uuid, item uuid, score int, note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o shop_orders;
begin
 select * into o from shop_orders where id=invoice and buyer=a and method is not null
 and state='completed' and completed_at is not null and paid_at is not null for share;
 if not found or not exists(select from shop_accounts where id=a and not blocked)
 or not exists(select from shop_products p join shop_stores s on s.id=p.tenant_id
 where p.id=item and p.tenant_id=o.tenant_id and s.owner_id<>a)
 or not (o.items @> jsonb_build_array(jsonb_build_object('id',item)))
 or not (exists(select from shop_intents where sale=o.id and status='paid' and amount=o.total)
 or exists(select from shop_credit where sale=o.id and amount=-o.total))
 then raise insufficient_privilege; end if;
 insert into shop_reviews(tenant_id,sale,product,buyer,stars,body)
 values(o.tenant_id,o.id,item,a,score,btrim(note));
end $$;

create function public.shop_ratings(a uuid) returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
 with eligible as (
 select r.* from shop_reviews r join shop_stores s on s.id=r.tenant_id
 join shop_accounts u on u.id=s.owner_id join shop_products p on p.id=r.product and p.tenant_id=s.id
 join shop_accounts b on b.id=r.buyer
 where s.approved and not u.blocked and p.visible and not b.blocked
 and not exists(select from shop_intents i where i.sale=r.sale and i.status='reversed')
 ), grouped as (
 select product,stars,count(*) as n from eligible group by product,stars
 ), totals as (
 select product,jsonb_object_agg(stars,n) as counts from grouped group by product
 ), recent as (
 select product,stars,body,created_at,row_number() over(partition by product order by created_at desc) as pos
 from eligible where body<>''
 )
 select jsonb_build_object('counts',(select jsonb_object_agg(product,counts) from totals),
 'recent',(select jsonb_agg(to_jsonb(r)-'pos' order by created_at desc) from recent r where pos<=3),
 'mine',(select jsonb_object_agg(sale::text||':'||product::text,stars) from shop_reviews where buyer=a))
$$;
revoke all on function public.shop_rate(uuid,uuid,uuid,int,text),public.shop_ratings(uuid) from public,anon,authenticated;
grant execute on function public.shop_rate(uuid,uuid,uuid,int,text),public.shop_ratings(uuid) to service_role;
commit;
