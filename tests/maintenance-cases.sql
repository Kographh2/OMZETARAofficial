-- After maintenance.sql and 0030_maintenance.sql in a disposable database.
do $$
declare owner_id uuid:=gen_random_uuid(); staff uuid:=gen_random_uuid(); rev uuid; original uuid; w boolean; a boolean; info jsonb;
begin
 insert into platform_admins values(owner_id,'platform_super_admin');
 original:=(read_maintenance()->>'revision')::uuid;
 rev:=original;
 if has_function_privilege('authenticated','public.configure_maintenance(uuid,boolean,boolean,text,text,uuid)','execute') then raise exception 'Direct write allowed';end if;
 begin
 perform configure_maintenance(staff,true,true,'working','Test',rev);
 raise exception 'Non-admin accepted';
 exception when insufficient_privilege then null;end;
 foreach w in array array[false,true] loop
 foreach a in array array[false,true] loop
 rev:=configure_maintenance(owner_id,w,a,'checking','Test',rev);
 perform set_config('test.uid',staff::text,true);
 info:=read_maintenance();
 if (info->>'web')::boolean is distinct from w or (info->>'app')::boolean is distinct from a
  or (info->>'exempt')::boolean is not false or (info->>'revision')::uuid is distinct from rev then raise exception 'Bad channel';end if;
 perform set_config('test.uid',owner_id::text,true);
 if (read_maintenance()->>'exempt')::boolean is not true then raise exception 'Admin blocked';end if;
 perform set_config('test.uid','',true);
 if (read_maintenance()->>'exempt')::boolean is not false then raise exception 'Anonymous exempt';end if;
 end loop;
 end loop;
 begin
 perform configure_maintenance(owner_id,false,false,'working','',original);
 raise exception 'Concurrent change lost';
 exception when others then if sqlerrm<>'STALE_MAINTENANCE' then raise;end if;end;
 if (select count(*) from audit_logs)<>4 then raise exception 'Audit count'; end if;
end $$;
