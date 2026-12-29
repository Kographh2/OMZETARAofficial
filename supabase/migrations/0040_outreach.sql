begin;
create table public.outreach_sender(
 singleton boolean primary key default true check(singleton),
 host text not null, sender text not null, vault_id uuid not null,
 changed_at timestamptz not null default now()
);
create table public.business_leads(
 id uuid primary key default gen_random_uuid(), business text not null check(length(business) between 2 and 120),
 city text not null, email text not null unique check(email=lower(trim(email))), phone text, website text, source text not null,
 evidence text, consent_at timestamptz, created_at timestamptz not null default now(),
 state text not null default 'new' check(state in ('new','ready','queued','sending','sent','failed','stopped')),
 optout uuid unique not null default gen_random_uuid(), job uuid unique, queued_at timestamptz, sent_at timestamptz,
 check(state in ('new','stopped') or (consent_at is not null and length(trim(evidence))>=8))
);
alter table public.outreach_sender enable row level security;
alter table public.business_leads enable row level security;
revoke all on public.business_leads, public.outreach_sender from public,anon,authenticated,service_role;
grant select(id,business,city,email,phone,website,source,state,consent_at,created_at,queued_at,sent_at) on public.business_leads to service_role;
grant select(sender,host,changed_at) on public.outreach_sender to service_role;

create function public.manage_outreach(actor uuid,op text,p jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare n int:=0; s uuid; item uuid; ticket uuid; lead record; remaining int;
begin
 if not exists(select from public.platform_admins where user_id=actor and role='platform_super_admin') then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(704013);
 if op='sender' then
   select vault_id into s from public.outreach_sender;
   if s is null then
     s:=vault.create_secret((p->'credentials')::text);
     insert into public.outreach_sender(host,sender,vault_id) values(p->>'host',p->>'sender',s);
   else
     perform vault.update_secret(s,(p->'credentials')::text);
     update public.outreach_sender set host=p->>'host',sender=p->>'sender',changed_at=now() where singleton;
   end if;
   n:=1;
 elsif op='add' then
   insert into public.business_leads(business,city,email,phone,website,source)
   values(p->>'business',p->>'city',lower(trim(p->>'email')),p->>'phone',p->>'website',p->>'source')
   on conflict(email) do nothing returning id into item;
   get diagnostics n=row_count;
 elsif op='consent' then
   item:=(p->>'id')::uuid;
   update public.business_leads set evidence=p->>'evidence',consent_at=now(),state='ready'
   where id=item and state='new' and length(trim(p->>'evidence')) between 8 and 300;
   get diagnostics n=row_count;
 elsif op='stop' then
   item:=(p->>'id')::uuid;
   update public.business_leads set state='stopped',job=null where id=item and state<>'stopped';
   get diagnostics n=row_count;
 elsif op='send' then
   if not exists(select from public.outreach_sender) or (p->>'base') !~ '^https://[a-z0-9.-]+$' then raise exception 'CONFIG';end if;
   select 20-count(*) into remaining from public.business_leads where queued_at>now()-interval '1 day';
   for lead in select id from public.business_leads where state='ready' and consent_at is not null
    and id in (select value::uuid from jsonb_array_elements_text(p->'ids')) order by consent_at limit greatest(0,remaining) for update loop
     ticket:=gen_random_uuid();
     update public.business_leads set state='queued',queued_at=now(),job=ticket where id=lead.id;
     perform net.http_post(url:=(p->>'base')||'/api/outreach/send',body:=jsonb_build_object('job',ticket),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=30000);
     n:=n+1;
   end loop;
 else raise exception 'INVALID_ACTION';end if;
 insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
 values(actor,'outreach.'||op,'outreach',coalesce(item::text,'platform'),jsonb_build_object('count',n));
 return n;
end $$;

create function public.take_outreach(ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.business_leads;
begin
 update public.business_leads set state='sending' where job=ticket and state='queued'
 and queued_at>now()-interval '10 minutes' and consent_at is not null returning * into l;
 if not found then return null;end if;
 return (select jsonb_build_object('business',l.business,'email',l.email,'optout',l.optout,'host',s.host,'sender',s.sender,'credentials',v.decrypted_secret::jsonb)
 from public.outreach_sender s join vault.decrypted_secrets v on v.id=s.vault_id);
end $$;
create function public.finish_outreach(ticket uuid,ok boolean) returns void language sql security definer set search_path='' as $$
 update public.business_leads set job=null,state=case when ok then 'sent' else 'failed' end,sent_at=case when ok then now() end where job=ticket and state='sending'
$$;
create function public.stop_outreach(token uuid) returns void language sql security definer set search_path='' as $$
 update public.business_leads set state='stopped',job=null where optout=token
$$;
revoke all on function public.manage_outreach(uuid,text,jsonb), public.take_outreach(uuid),public.finish_outreach(uuid,boolean),public.stop_outreach(uuid) from public,anon,authenticated;
grant execute on function public.manage_outreach(uuid,text,jsonb), public.take_outreach(uuid),public.finish_outreach(uuid,boolean),public.stop_outreach(uuid) to service_role;
commit;
