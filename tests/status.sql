-- Run after maintenance-cases.sql and 0031_status.sql.
do $$
declare actor uuid:=(select user_id from platform_admins where role='platform_super_admin' limit 1);
 rev uuid:=(read_maintenance()->>'revision')::uuid;
begin
 rev:=configure_maintenance(actor,true,true,'working','Uji',rev);
 begin
 perform configure_maintenance(actor,false,true,'checking','',rev);
 raise exception 'Skipped check';
 exception when others then if sqlerrm<>'CHECK_REQUIRED' then raise;end if;end;
 rev:=configure_maintenance(actor,true,true,'checking','Verifikasi',rev);
 if read_maintenance()#>>'{steps,working,message}' is distinct from 'Uji' then raise exception 'Lost progress'; end if;
 rev:=configure_maintenance(actor,false,true,'checking','Aplikasi',rev);
 rev:=configure_maintenance(actor,false,false,'checking','',rev);
 if read_maintenance()->'steps'<>'{}'::jsonb or (select count(*) from status_updates where kind='resolved')<>2 then raise exception 'Resolution';end if;
 begin
 perform publish_status_news(gen_random_uuid(),'Berita','Uji');
 raise exception 'Unauthorized';
 exception when insufficient_privilege then null;end;
 perform publish_status_news(actor,'Berita','Uji');
 if (select count(*) from status_updates where kind='news')<>1 or has_function_privilege('authenticated','public.publish_status_news(uuid,text,text)','execute') then raise exception 'News';end if;
end $$;
