do $$
declare t uuid:=gen_random_uuid();b uuid:=gen_random_uuid();a uuid:=gen_random_uuid();i uuid:=gen_random_uuid();m uuid:=gen_random_uuid();k uuid;
begin
 insert into tenants(id) values(t);
 insert into pos_installations values(i,'device');
 insert into qris_monitors values(m,i,t,b,a,'viewer','qris',null,now());
 insert into qris_live_monitors(id) values(m);
 k:=(display_control(t,b,a,'device',m,'start','member',null)->>'ticket')::uuid;
 assert display_viewer('other',null,null) is null;
 assert display_viewer('viewer',k,'R123456789AB') is null;
 assert display_viewer('viewer',null,null)->>'kind'='member';
 assert display_viewer('viewer',k,'P123456789AB')->>'ok'='true';
 assert display_viewer('viewer',k,'P123456789AB') is null;
 assert display_control(t,b,a,'device',m,'read','member',k)->>'result'='P123456789AB';
 assert display_viewer('viewer',null,null) is null;
 k:=(display_control(t,b,a,'device',m,'start','order',null)->>'ticket')::uuid;
 assert display_viewer('viewer',k,'OMZ:ORDER:ORD-123')->>'ok'='true';
 begin
 perform display_control(gen_random_uuid(),b,a,'device',m,'read','order',k);
 raise exception 'wrong tenant';
 exception when others then assert sqlerrm='MONITOR_INACTIVE',sqlerrm;end;
 update qris_monitors set payment_id=gen_random_uuid();
 k:=(display_control(t,b,a,'device',m,'start','member',null)->>'ticket')::uuid;
 assert display_viewer('viewer',null,null)->>'kind'='member';
 update qris_monitors set viewer_hash='unpaid';
 assert display_viewer('unpaid',null,null) is null;
 update qris_monitors set payment_id=null,viewer_hash='viewer';
 update qris_monitors set purpose='queue';
 begin
 perform display_control(t,b,a,'device',m,'start','order',null);
 raise exception 'queue screen';
 exception when others then assert sqlerrm='MONITOR_INACTIVE',sqlerrm;end;
end $$;
