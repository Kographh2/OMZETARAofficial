do $$
declare t uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 k uuid:=gen_random_uuid(); one uuid:=gen_random_uuid(); two uuid:=gen_random_uuid(); b jsonb;
begin
 insert into tenants values(t,'Toko','toko','active',true);
 insert into tenant_settings values(t,true);
 insert into tenant_memberships values(t,a,'tenant_admin',true),(t,c,'cashier',true);
 insert into orders values(gen_random_uuid(),t,null,c,'pos','before');
 assert not exists(select from queue_tickets);
 begin
  perform queue_config(c,t,true,'x'); raise exception 'cashier escalation';
 exception when others then assert sqlerrm='FORBIDDEN'; end;
 perform queue_config(a,t,true,'Promosi');
 insert into orders values(k,t,null,c,'pos','direct'),(one,t,null,null,'self_order','first'),(two,t,null,null,'self_order','second');
 assert queue_progress(t,two)->>'ahead'='1';
 assert queue_progress(stranger,one) is null;
 assert queue_progress(t,k) is null;
 assert jsonb_array_length(queue_control(a,t,null,null,'read')->'tickets')=2;
 assert jsonb_array_length(queue_control(c,t,null,null,'read')->'tickets')=3;
 begin
  perform queue_control(stranger,t,null,null,'read'); raise exception 'tenant leak';
 exception when others then assert sqlerrm='FORBIDDEN'; end;
 begin
  perform queue_control(a,t,null,k,'call'); raise exception 'wrong cashier';
 exception when others then assert sqlerrm='INVALID_TICKET'; end;
 perform queue_control(c,t,null,one,'call');
 assert queue_progress(t,two)->>'ahead'='0';
 assert exists(select from wakes where topic='queue-'||(queue_progress(t,one)->>'channel'));
 insert into qris_live_monitors values('viewer',null,now(),t,c,null);
 b:=queue_monitor('viewer');
 assert b->'tickets'->0->>'number'='O1';
 assert not (b->'tickets'->0 ? 'order') and not (b->'tickets'->0 ? 'id');
 assert queue_monitor('stranger') is null;
 perform queue_control(c,t,null,one,'finish');
 assert not exists(select from orders where paid_at is not null or status<>'pending');
 update orders set status='cancelled' where id=two;
 assert jsonb_array_length(queue_control(c,t,null,null,'read')->'tickets')=1;
 perform queue_config(a,t,false,'');
 assert queue_monitor('viewer') is null and queue_progress(t,two) is null;
end $$;
