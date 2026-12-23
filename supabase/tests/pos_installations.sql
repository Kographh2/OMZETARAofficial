-- Run in an isolated test database after migrations.
begin;
do $$ declare a uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
begin
insert into auth.users(id) values(a),(u);
insert into profiles(id) values(a),(u) on conflict do nothing;
insert into platform_admins(user_id) values(a);
insert into tenants(id,owner_user_id,name,slug) values(t,u,'Shop','shop');
insert into tenant_memberships(user_id,tenant_id,role) values (u,t,'tenant_admin');
insert into branches(id,tenant_id,name) values(b,t,'Branch');
insert into licenses(tenant_id,expires_at) values(t,now()+interval '1 day');
insert into pos_installations(tenant_id,branch_id,admin_id,issued_by,platform,invitation_hash,expires_at) values(t,b,u,a,'tablet','test',now()+interval '5 minutes');
begin
 insert into pos_installations(tenant_id,branch_id,admin_id,issued_by,platform,invitation_hash,expires_at)
 values(t,b,a,a,'tablet','wrong-admin',now()+interval '5 minutes');
 raise exception 'unauthorized target accepted';
exception when raise_exception then
 if sqlerrm <> 'Inactive POS target' then raise; end if;
end;
update pos_installations set invitation_hash=null,pin_hash='pin' where tenant_id=t;
update pos_installations set pin_hash=null,token_hash='token',connected_at=now() where tenant_id=t;
assert (select count(*) from pos_live_tokens where tenant_id=t)=1;
update licenses set status='expired' where tenant_id=t;
assert (select count(*) from pos_live_tokens where tenant_id=t)=0;
update pos_installations set token_hash=null,revoked_at=now() where tenant_id=t;
assert (select count(*) from audit_logs where tenant_id=t and action like 'installation.%')=4;
end $$;
rollback;
