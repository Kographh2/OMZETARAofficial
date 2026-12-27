-- Requires operations-fixture.sql and 0028_operations.sql on a disposable database.
do $$
declare
 t uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); u uuid:=gen_random_uuid();
 sid uuid:=gen_random_uuid(); oid uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid();
 cid uuid:=gen_random_uuid(); snapshot jsonb; close_cmd jsonb; next_cmd jsonb;
begin
 insert into tenants values(t,'active');
 insert into branches values(b,t,true);
 insert into profiles values(u);
 insert into tenant_memberships values(t,u,'cashier',true);
 begin
   perform pos_operations(t,b,u,'{}');
   raise exception 'unassigned cashier accepted';
 exception when insufficient_privilege then null; end;
 insert into staff_profiles values(t,u,b,true);
 insert into licenses values(t,'trial',now()+interval '1 day',now());
 begin
   perform pos_operations(gen_random_uuid(),b,u,'{}');
   raise exception 'foreign tenant accepted';
 exception when insufficient_privilege then null; end;
 perform pos_operations(t,b,u,jsonb_build_object('action','open','id',sid,'amount',100));
 insert into orders values(oid,t,b,now(),null,'pending','A','Ani','pickup','Tanpa es');
 insert into order_items values(gen_random_uuid(),t,oid,'Teh',1,'Hangat','[]');
 insert into payments values(pid,t,oid,'qris','processing',700,300,u,'{}');
 close_cmd:=jsonb_build_object('action','close','id',sid,'amount',100,'expected',100);
 if not (pos_operations(t,b,u,close_cmd) ? 'conflict') then raise exception 'pending close'; end if;
 update payments set status='paid' where id=pid;
 update payments set status='paid' where id=pid;
 insert into payments values(cid,t,oid,'cash','paid',500,0,null,'{}');
 insert into audit_logs values(u,t,'payment.settled','payment',cid::text,jsonb_build_object('method','cash','order_id',oid));
 snapshot:=pos_operations(t,b,u,'{}');
 if snapshot#>>'{shift,expected}' is distinct from '900' or snapshot#>>'{tickets,0,notes}' is distinct from 'Tanpa es'
   or snapshot#>>'{tickets,0,items,0,notes}' is distinct from 'Hangat' then raise exception 'incorrect snapshot %',snapshot; end if;
 next_cmd:=jsonb_build_object('action','advance','id',oid,'status','pending');
 perform pos_operations(t,b,u,next_cmd);
 if not (pos_operations(t,b,u,next_cmd) ? 'conflict') then raise exception 'stale ticket'; end if;
 if not (pos_operations(t,b,u,close_cmd) ? 'conflict') then raise exception 'stale close'; end if;
 close_cmd:=close_cmd||'{"expected":900,"amount":850}'::jsonb;
 if not (pos_operations(t,b,u,close_cmd) ? 'conflict') then raise exception 'unexplained difference'; end if;
 perform pos_operations(t,b,u,close_cmd||'{"note":"Selisih"}'::jsonb);
 if pos_operations(t,b,u,'{}')#>>'{history,0,counted}' is distinct from '850' then raise exception 'missing close'; end if;
 insert into licenses values(t,'revoked',now()+interval '1 day',now()+interval '1 second');
 begin
   perform pos_operations(t,b,u,'{}');
   raise exception 'revoked license accepted';
 exception when others then if sqlerrm<>'LICENSE_INACTIVE' then raise; end if; end;
 raise notice 'operations passed';
end $$;

