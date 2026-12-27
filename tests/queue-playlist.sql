do $$
declare t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
begin
 insert into tenants values(t,'Store','store','active',true);
 insert into tenant_memberships values(t,a,'tenant_admin',true);
 insert into tenant_memberships values(t,b,'cashier',true);
 perform queue_config_playlist(a,t,true,array['Satu','Dua'],'{}');
 if (queue_control(b,t,null,null,'read')->'playlist') is distinct from '["Satu","Dua"]'::jsonb then raise exception 'Playback mismatch'; end if;
 begin
  perform queue_config_playlist(b,t,true,array['Tiga'],array['Satu','Dua']);
  raise exception 'Cashier write accepted';
 exception when others then if sqlerrm <> 'FORBIDDEN' then raise; end if; end;
 begin
  perform queue_config_playlist(a,t,true,array['Tiga'],'{}');
  raise exception 'Stale write accepted';
 exception when others then if sqlerrm <> 'STALE_PLAYLIST' then raise; end if; end;
 perform queue_config_playlist(a,t,true,array['Dua','Satu'],array['Satu','Dua']);
 if (queue_control(b,t,null,null,'read')->>'promo') is distinct from 'Dua' then raise exception 'Legacy mismatch'; end if;
end $$;

