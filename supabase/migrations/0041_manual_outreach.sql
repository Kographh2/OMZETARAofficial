begin;
-- A manual record is an operator report, never proof of consent or SMTP delivery.
alter table public.business_leads
 drop constraint business_leads_state_check,
 drop constraint business_leads_check,
 add constraint lead_delivery_state check(state in ('new','ready','queued','sending','sent','failed','stopped','manual')),
 add constraint lead_campaign_permission check(state in ('new','stopped','manual') or
 (consent_at is not null and evidence is not null and length(trim(evidence))>=8));

create function public.manual_outreach(actor uuid,contact uuid,record_sent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.business_leads;
begin
 if not exists(select from public.platform_admins where user_id=actor and role='platform_super_admin') then
   raise insufficient_privilege;
 end if;
 select * into l from public.business_leads where id=contact and state in ('new','ready') for update;
 if not found then return null; end if;
 if record_sent then
   update public.business_leads set state='manual',sent_at=now() where id=l.id;
   insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata_redacted)
   values(actor,'outreach.record_manual','outreach',l.id::text,'{}');
   return jsonb_build_object('recorded',true);
 end if;
 return jsonb_build_object('business',l.business,'email',l.email,'optout',l.optout);
end $$;
revoke all on function public.manual_outreach(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.manual_outreach(uuid,uuid,boolean) to service_role;
commit;
