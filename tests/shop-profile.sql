-- Run after shop-live.sql and 0046 in a disposable test database.
do $$
declare customer uuid; stranger uuid;
begin
 select buyer into strict customer from shop_credit limit 1;
 select id into strict stranger from shop_accounts where id<>customer limit 1;
 assert not has_table_privilege('anon','shop_avatars','select');
 assert not has_table_privilege('authenticated','shop_avatars','insert');
 assert not has_function_privilege('authenticated','shop_credit_history(uuid)','execute');
 assert exists(select 1 from shop_credit_history(customer));
 assert not exists(select 1 from shop_credit_history(stranger));
 insert into shop_avatars(account_id,image) values(customer,'YWJj');
 assert not exists(select from shop_avatars where account_id=stranger);
 update shop_accounts set blocked=true where id=customer;
 assert not exists(select 1 from shop_credit_history(customer));
 update shop_accounts set blocked=false where id=customer;
 delete from shop_avatars where account_id=customer;
end $$;
