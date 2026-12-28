-- After display-roles, queue-playlist, qris-items and migration 0033.
do $$
declare v jsonb;
begin
 update qris_monitors set pulse_at=now() where viewer_hash='payment-view';
 update queue_demo set enabled=true,playlist=array['Promo hari ini']
 where tenant_id=(select tenant_id from qris_monitors where viewer_hash='payment-view');
 update orders set status='pending' where id=(
   select p.order_id from payments p join qris_monitors m on m.payment_id=p.id and m.tenant_id=p.tenant_id
   where m.viewer_hash='payment-view');
 v:=qris_monitor_read('payment-view');
 assert v->>'state'='qris' and v#>>'{playlist,0}'='Promo hari ini' and v#>>'{lines,0,name}'='Kopi';
 update qris_monitors set payment_id=null where viewer_hash='payment-view';
 v:=qris_monitor_read('payment-view');
 assert v->>'state'='idle' and v#>>'{playlist,0}'='Promo hari ini';
 assert not (v?'tickets' or v?'lines' or v?'content');
 update queue_demo set enabled=false;
 assert not (qris_monitor_read('payment-view')?'playlist');
 assert qris_monitor_read('invalid') is null;
end $$;
