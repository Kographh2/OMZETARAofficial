begin;
-- First-party customer funds only. No merchant settlement, transfers or merchant ledger imports.
create table public.omzepay_config (
 singleton boolean primary key default true check(singleton),
 deposits boolean not null default false, withdrawals boolean not null default false
);
insert into public.omzepay_config default values;
create table public.omzepay_entries (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.shop_accounts,
 request_id uuid not null, unique(account_id,request_id),
 amount bigint not null check(amount between 10000 and 1000000),
 channel text not null check(channel in ('QRIS','ALFAMART','INDOMARET','BANK')),
 status text not null check(status in ('creating','issued','paid','review','reversed','queued','approved','sent','rejected')),
 partner text, contract text, code text, payable bigint, fee bigint not null default 0 check(fee>=0),
 expires timestamptz, event_id text unique, paid_at timestamptz,
 bank_hint text, bank_ref text unique, operator_id uuid, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(partner,contract),
 check((channel='BANK' and status in ('queued','approved','sent','rejected') and bank_hint is not null)
 or (channel<>'BANK' and status in ('creating','issued','paid','review','reversed') and partner is not null))
);
create index omzepay_history on omzepay_entries(account_id,created_at desc);
create unique index omzepay_single_hold on omzepay_entries(account_id) where status in ('queued','approved');
alter table omzepay_entries enable row level security;
alter table omzepay_config enable row level security;
revoke all on omzepay_entries,omzepay_config from public,anon,authenticated,service_role;

create function public.omzepay_available(a uuid) returns bigint language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(sum(case when status='paid' then amount when status in ('queued','approved','sent') then -amount else 0 end),0)::bigint
 from omzepay_entries where account_id=a
$$;

create function public.omzepay_state(a uuid,staff boolean) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if staff then
 if not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 return jsonb_build_object('queue',(select jsonb_agg(jsonb_build_object('id',e.id,'name',u.name,'email',u.email,'amount',e.amount,'status',e.status,'channel',e.channel,'bank',e.bank_hint,'created',e.created_at) order by e.created_at)
 from omzepay_entries e join shop_accounts u on u.id=e.account_id where e.status in ('queued','approved','review','reversed') or (e.status='creating' and e.created_at<now()-interval '2 minutes')));
 end if;
 if not exists(select from shop_accounts where id=a and not blocked) then raise insufficient_privilege;end if;
 return (select jsonb_build_object('available',greatest(0,omzepay_available(a)),
 'held',coalesce((select sum(amount) from omzepay_entries where account_id=a and status in ('queued','approved')),0),
 'qris',c.deposits and not m.qris,'retail',c.deposits and not m.retail,
 'withdraw',c.withdrawals and not exists(select from omzepay_entries where account_id=a and status in ('review','reversed')),
 'history',(select jsonb_agg(x order by x.created desc) from
 (select id,amount,channel,case when status in ('creating','issued') and expires<=now() then 'expired' else status end as status,
 created_at as created,expires,payable,fee,bank_hint as bank from omzepay_entries where account_id=a order by created_at desc limit 50) x))
 from omzepay_config c cross join channel_maintenance m);
end $$;

create function public.omzepay_begin(a uuid,k uuid,n bigint,ch text,issuer text,hint text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare e omzepay_entries; cfg omzepay_config;
begin
 perform 1 from shop_accounts where id=a and not blocked for update;
 if not found or n is null or n not between 10000 and 1000000 or k is null then raise insufficient_privilege;end if;
 select * into cfg from omzepay_config for share;
 if not found then raise insufficient_privilege;end if;
 select * into e from omzepay_entries where account_id=a and request_id=k;
 if found then
 if e.amount<>n or e.channel is distinct from ch or e.bank_hint is distinct from hint or e.partner is distinct from issuer then raise exception 'CONFLICT';end if;
 return jsonb_build_object('id',e.id,'status',e.status);
 end if;
 if ch='BANK' then
 if not cfg.withdrawals or hint is null or hint !~ '^[A-Za-z .-]{2,36} [0-9]{4}$' or issuer is not null then raise insufficient_privilege;end if;
 if exists(select from omzepay_entries where account_id=a and status in ('queued','approved','review','reversed')) then raise exception 'HOLD';end if;
 if omzepay_available(a)<n then raise exception 'BALANCE';end if;
 insert into omzepay_entries(account_id,request_id,amount,channel,status,bank_hint) values(a,k,n,ch,'queued',hint) returning * into e;
 else
 if not cfg.deposits or nullif(trim(issuer),'') is null or hint is not null or not exists(select from channel_maintenance where
 (ch='QRIS' and not qris) or (ch in ('ALFAMART','INDOMARET') and not retail)) then raise insufficient_privilege;end if;
 if exists(select from omzepay_entries where account_id=a and ((status in ('creating','issued') and expires>now()) or status in ('review','reversed'))) then raise exception 'HOLD';end if;
 if (select count(*) from omzepay_entries where account_id=a and created_at>now()-interval '1 hour')>=10 then raise exception 'LIMIT';end if;
 insert into omzepay_entries(account_id,request_id,amount,channel,status,partner,expires) values(a,k,n,ch,'creating',issuer,now()+interval '1 hour') returning * into e;
 end if;
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted) values(a,'omzepay.'||e.status,'account',e.id::text,jsonb_build_object('channel',ch,'amount',n));
 return jsonb_build_object('id',e.id,'status',e.status,'new',true,'amount',e.amount);
end $$;

create function public.omzepay_issue(a uuid,i uuid,contract_in text,content text,total bigint,cost bigint,expiry timestamptz) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update omzepay_entries set code=content,contract=contract_in,payable=total,fee=cost,expires=expiry,status='issued',updated_at=now()
 where id=i and account_id=a and status='creating' and length(trim(contract_in)) between 1 and 200
 and ((channel='QRIS' and length(content) between 10 and 4096) or (channel in ('ALFAMART','INDOMARET') and content ~ '^[0-9A-Za-z-]{3,64}$'))
 and cost between 0 and 100000 and total in (amount,amount+cost) and expiry>now() and expiry<=now()+interval '1 hour';
 return found;
end $$;

create function public.omzepay_ticket(a uuid,i uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('code',code,'channel',channel,'fee',fee,'total',payable,'expires',expires,'amount',amount)
 from omzepay_entries e join shop_accounts u on u.id=e.account_id cross join channel_maintenance m cross join omzepay_config c
 where e.id=i and u.id=a and not u.blocked and e.status='issued' and expires>now() and c.deposits
 and ((channel='QRIS' and not m.qris) or (channel<>'QRIS' and not m.retail))
$$;

create function public.omzepay_confirm(i uuid,issuer text,received bigint,event_key text,outcome text,ch text,code_in text,contract_in text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare e omzepay_entries; locked boolean;
begin
 select u.blocked into locked from shop_accounts u join omzepay_entries x on x.account_id=u.id where x.id=i for update of u;
 select * into e from omzepay_entries where id=i and partner=issuer and channel=ch for update;
 if not found or e.channel='BANK' or e.contract is null or e.payable is distinct from received or nullif(trim(event_key),'') is null
 or (ch<>'QRIS' and (e.code is distinct from code_in or e.contract is distinct from contract_in))
 or (ch='QRIS' and contract_in is not null and e.contract<>contract_in) then return false;end if;
 if e.status='reversed' then return true;end if;
 if outcome='refunded' then
 update omzepay_entries set status='reversed',updated_at=now() where id=i;
 elsif outcome='paid' then
 if e.status in ('paid','review') then return true;end if;
 if e.status<>'issued' then return false;end if;
 update omzepay_entries set status=case when locked or expires<=now() then 'review' else 'paid' end,
 event_id=event_key,paid_at=now(),updated_at=now() where id=i;
 else return false;end if;
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted) values(e.account_id,'omzepay.callback.'||outcome,'account',i::text,jsonb_build_object('channel',ch,'received',received));
 return true;
end $$;

create function public.omzepay_process(a uuid,i uuid,step text,reference text) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare e omzepay_entries; locked boolean;
begin
 if not exists(select from platform_admins where user_id=a and role='platform_super_admin') then raise insufficient_privilege;end if;
 select u.blocked into locked from shop_accounts u join omzepay_entries x on x.account_id=u.id where x.id=i for update of u;
 select * into e from omzepay_entries where id=i and channel='BANK' and account_id<>a and status in ('queued','approved') for update;
 if not found then raise insufficient_privilege;end if;
 if step='reject' and e.status='queued' then
 update omzepay_entries set status='rejected',operator_id=a,updated_at=now() where id=i;
 else
 if locked or omzepay_available(e.account_id)<0 or not exists(select from omzepay_config where withdrawals)
 or exists(select from omzepay_entries where account_id=e.account_id and status in ('review','reversed')) then raise insufficient_privilege;end if;
 if step='approve' and e.status='queued' then
 update omzepay_entries set status='approved',operator_id=a,updated_at=now() where id=i;
 elsif step='sent' and e.status='approved' and e.operator_id=a and reference ~ '^[A-Za-z0-9._/-]{6,80}$' then
 update omzepay_entries set status='sent',bank_ref=lower(reference),updated_at=now() where id=i;
 else raise insufficient_privilege;end if;
 end if;
 insert into audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted) values(a,'omzepay.'||step,'account',i::text,jsonb_build_object('amount',e.amount));
 return true;
end $$;
do $$
declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname in
 ('omzepay_available','omzepay_state','omzepay_begin','omzepay_issue','omzepay_ticket','omzepay_confirm','omzepay_process') loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',f);
 if f::text not like '%omzepay_available(%' then execute format('grant execute on function %s to service_role',f);end if;
 end loop;
end $$;
-- Disable new store-specific deposits. Preserve outstanding tickets and already funded store credit.
alter function public.shop_prepare(uuid,uuid,uuid,uuid,bigint) rename to shop_prepare_internal;
revoke all on function public.shop_prepare_internal(uuid,uuid,uuid,uuid,bigint) from service_role;
create function public.shop_prepare(a uuid,t uuid,sale_id uuid,request_key uuid,deposit bigint) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if sale_id is null or deposit is not null then raise insufficient_privilege;end if;
 return shop_prepare_internal(a,t,sale_id,request_key,null);
end $$;
revoke all on function public.shop_prepare(uuid,uuid,uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.shop_prepare(uuid,uuid,uuid,uuid,bigint) to service_role;
commit;
