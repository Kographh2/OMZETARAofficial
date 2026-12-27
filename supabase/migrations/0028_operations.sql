-- Requires 0027. One drawer per operator and branch. Amounts are gross cash
-- received after change. A refund does not establish a physical cash payout.
create table public.pos_shifts (
 id uuid primary key,
 tenant_id uuid not null references public.tenants,
 branch_id uuid not null references public.branches,
 operator_id uuid not null references public.profiles,
 opened_at timestamptz not null default clock_timestamp(),
 closed_at timestamptz,
 opening bigint not null check(opening>=0),
 cash bigint not null default 0 check(cash>=0),
 split bigint not null default 0 check(split>=0),
 expected bigint generated always as (opening+cash+split) stored,
 counted bigint check(counted>=0),
 note text check(length(note)<=500),
 check ((closed_at is null) = (counted is null)),
 unique(tenant_id,id)
);
create unique index pos_one_open on public.pos_shifts(tenant_id,branch_id,operator_id) where closed_at is null;
create index pos_history on public.pos_shifts(tenant_id,branch_id,operator_id,closed_at desc);
create table public.pos_shift_receipts (
 tenant_id uuid not null,
 shift_id uuid not null,
 payment_id uuid primary key references public.payments,
 amount bigint not null check(amount>0),
 is_split boolean not null,
 foreign key(tenant_id,shift_id) references public.pos_shifts(tenant_id,id)
);
alter table public.pos_shifts enable row level security;
alter table public.pos_shift_receipts enable row level security;
revoke all on public.pos_shifts,public.pos_shift_receipts from public,anon,authenticated;
create index pos_pending_split on public.payments(tenant_id,split_actor) where cash_portion_idr>0;
create index pos_kitchen on public.orders(tenant_id,branch_id,paid_at) where paid_at is not null and refunded_at is null;

-- Cash is attributed to the settling user, even for customer-created orders.
-- Serialize pending split creation and settlement with drawer reconciliation.
create function public.pos_record_cash() returns trigger language plpgsql security definer set search_path='' as $$
declare
 p public.payments; operator uuid; branch uuid; sid uuid; part boolean; value_idr bigint;
begin
 part := tg_table_name='payments';
 if part then
   p := new;
   operator := p.split_actor;
   value_idr := p.cash_portion_idr;
 else
   select * into p from public.payments where tenant_id=new.tenant_id and id=new.target_id::uuid
     and payment_method='cash' and status='paid' and order_id=(new.metadata_redacted->>'order_id')::uuid;
   if not found then return new; end if;
   operator := new.actor_user_id;
   value_idr := p.amount_idr;
 end if;
 if operator is null or value_idr is null or value_idr<=0 then return new; end if;
 select branch_id into branch from public.orders where tenant_id=p.tenant_id and id=p.order_id;
 if branch is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(p.tenant_id::text||branch::text||operator::text,0));
 if p.status<>'paid' or coalesce(p.metadata->>'environment','')='sandbox' then return new; end if;
 select id into sid from public.pos_shifts where tenant_id=p.tenant_id and branch_id=branch
   and operator_id=operator and closed_at is null;
 if found then
   insert into public.pos_shift_receipts values(p.tenant_id,sid,p.id,value_idr,part) on conflict do nothing;
   if found then
     update public.pos_shifts set cash=cash+case when part then 0 else value_idr end,
       split=split+case when part then value_idr else 0 end where tenant_id=p.tenant_id and id=sid;
   end if;
 end if;
 return new;
end $$;
revoke all on function public.pos_record_cash() from public,anon,authenticated;
create trigger pos_cash after insert on public.audit_logs for each row
 when (new.action='payment.settled' and new.target_type='payment' and new.metadata_redacted->>'method'='cash')
 execute function public.pos_record_cash();
create trigger pos_split after insert or update of status,cash_portion_idr,split_actor,payment_method on public.payments
 for each row when (new.payment_method='qris' and new.cash_portion_idr>0)
 execute function public.pos_record_cash();

create function public.pos_operations(t uuid,b uuid,actor uuid,cmd jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r text; op text:=coalesce(cmd->>'action','read'); key_id uuid:=(cmd->>'id')::uuid;
 amount bigint:=(cmd->>'amount')::bigint; memo text:=nullif(trim(cmd->>'note'),'');
 s public.pos_shifts; pending_count integer; o public.orders; dest text;
begin
 select role::text into r from public.tenant_memberships where tenant_id=t and user_id=actor and is_active;
 if r is null or r not in ('cashier','tenant_admin')
   or not exists(select from public.branches where tenant_id=t and id=b and is_active)
   or (r='cashier' and not exists(select from public.staff_profiles where tenant_id=t and user_id=actor
     and is_active and branch_id=b)) then
   raise insufficient_privilege;
 end if;
 -- Match pos_live_tokens, including for admins and reads. Never fall back
 -- to an older active license if the latest license was revoked.
 if not exists(select from public.tenants where id=t and status='active')
   or (select l.status in ('trial','active') and l.expires_at>now()
       from public.licenses l where l.tenant_id=t order by l.created_at desc limit 1) is not true
 then raise exception 'LICENSE_INACTIVE'; end if;
 if op='advance' then
   select * into o from public.orders where tenant_id=t and branch_id=b and id=key_id
     and paid_at is not null and refunded_at is null for update;
   if not found or o.status::text is distinct from cmd->>'status' or not exists(
     select from public.payments p where p.tenant_id=t and p.order_id=o.id and p.status='paid'
       and coalesce(p.metadata->>'environment','')<>'sandbox' and p.payment_method in ('cash','qris','transfer')) then
     return jsonb_build_object('conflict','Pesanan berubah. Muat ulang daftar dapur.');
   end if;
   dest:=case o.status when 'pending' then 'accepted' when 'accepted' then 'preparing'
     when 'preparing' then 'ready' when 'ready' then 'completed' end;
   if dest is null then raise insufficient_privilege; end if;
   perform public.transition_order_status(t,o.id,actor,r,dest,null);
   return jsonb_build_object('status',dest);
 end if;

 if op in ('open','close') then
   perform pg_advisory_xact_lock(hashtextextended(t::text||b::text||actor::text,0));
 end if;
 select * into s from public.pos_shifts where tenant_id=t and branch_id=b and operator_id=actor and closed_at is null;
 select count(*) into pending_count from public.payments p join public.orders ord
   on ord.tenant_id=p.tenant_id and ord.id=p.order_id
   where p.tenant_id=t and ord.branch_id=b and p.split_actor=actor and p.payment_method='qris'
     and p.cash_portion_idr>0 and p.status not in ('paid','failed','expired','cancelled','refunded');
 if op='open' then
   if s.id=key_id then return to_jsonb(s); end if;
   if s.id is not null then return jsonb_build_object('conflict','Shift sudah dibuka.'); end if;
   insert into public.pos_shifts(id,tenant_id,branch_id,operator_id,opening)
     values(key_id,t,b,actor,amount) returning * into s;
 elsif op='close' then
   if pending_count>0 then return jsonb_build_object('conflict','Tunggu penyelesaian pembayaran gabungan.'); end if;
   if s.id is null or s.id is distinct from key_id or s.expected is distinct from (cmd->>'expected')::bigint then
     return jsonb_build_object('conflict','Saldo atau shift berubah. Periksa kembali uang di laci.');
   end if;
   if amount<>s.expected and memo is null then return jsonb_build_object('conflict','Isi alasan selisih kas.'); end if;
   update public.pos_shifts set closed_at=clock_timestamp(),counted=amount,note=memo
     where tenant_id=t and id=s.id returning * into s;
 elsif op='read' then
   return jsonb_build_object('shift',case when s.id is not null then to_jsonb(s) end,'pending',pending_count,
    'history',(select coalesce(jsonb_agg(h order by h.closed_at desc),'[]') from
      (select * from public.pos_shifts where tenant_id=t and branch_id=b and operator_id=actor
         and closed_at is not null order by closed_at desc limit 10) h),
    'tickets',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,'number',a.order_number,'name',a.customer_name,'type',a.order_type,'notes',a.notes,
      'status',a.status,'time',a.paid_at,'items',(select coalesce(jsonb_agg(jsonb_build_object(
        'name',i.product_name_snapshot,'qty',i.quantity,'notes',i.notes,'options',i.options_snapshot) order by i.id),'[]')
        from public.order_items i where i.tenant_id=t and i.order_id=a.id)) order by a.paid_at,a.id),'[]')
      from public.orders a where a.tenant_id=t and a.branch_id=b and a.paid_at is not null
        and exists(select from public.payments p where p.tenant_id=t and p.order_id=a.id and p.status='paid'
          and coalesce(p.metadata->>'environment','')<>'sandbox' and p.payment_method in ('cash','qris','transfer'))
        and a.refunded_at is null and a.status in ('pending','accepted','preparing','ready')));
 else raise insufficient_privilege;
 end if;
 insert into public.audit_logs(actor_user_id,tenant_id,action,target_type,target_id,metadata_redacted)
 values(actor,t,'shift.'||op,'shift',s.id::text,jsonb_build_object('branch',b,'opening',s.opening,
   'expected',s.expected,'counted',s.counted,'difference',s.counted-s.expected));
 return to_jsonb(s);
end $$;
revoke all on function public.pos_operations(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.pos_operations(uuid,uuid,uuid,jsonb) to service_role;


