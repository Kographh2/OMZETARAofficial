        -- OMZETARA cash-confirmation QR tokens (additive).
        -- Applies only after 0015_api_platform.sql. Existing payments/orders are not modified.
        --
        -- The QR contains an opaque random token. The database stores only its SHA-256
        -- hash, so a database leak cannot be used to confirm cash payments. A token is
        -- bound to one tenant/order/payment, expires, and can be used once. Confirmation
        -- is atomic: the token is claimed before settlement, and all changes roll back
        -- if settlement fails.

        create table if not exists public.cash_confirmation_tokens (
          id uuid primary key default gen_random_uuid(),
          tenant_id uuid not null references public.tenants(id) on delete cascade,
          order_id uuid not null references public.orders(id) on delete cascade,
          payment_id uuid not null references public.payments(id) on delete cascade,
          token_hash text not null,
          expires_at timestamptz not null,
          used_at timestamptz,
          revoked_at timestamptz,
          created_at timestamptz not null default now(),
          last_scanned_at timestamptz,
          scan_count integer not null default 0 check (scan_count >= 0),
          constraint cash_confirmation_token_hash_64 check (length(token_hash) = 64),
          constraint cash_confirmation_token_used_after_created check (used_at is null or used_at > created_at)
        );

        create unique index if not exists cash_confirmation_token_hash_uidx
          on public.cash_confirmation_tokens (token_hash);

        -- At most one unused token per order/payment. create_cash_confirmation_token
        -- revokes older tokens before inserting under an advisory lock.
        create unique index if not exists cash_confirmation_active_uidx
          on public.cash_confirmation_tokens (order_id, payment_id)
          where used_at is null and revoked_at is null;

        create index if not exists idx_cash_confirmation_tokens_order
          on public.cash_confirmation_tokens (tenant_id, order_id, created_at desc);

        create index if not exists idx_cash_confirmation_tokens_payment
          on public.cash_confirmation_tokens (payment_id);

        alter table public.cash_confirmation_tokens enable row level security;

        -- Only the server service role reads/writes this table. Public status pages and
        -- scanners use server-side service-role calls; anon/authenticated get no access.
        revoke all on table public.cash_confirmation_tokens from anon, authenticated;
        grant select, insert, update, delete on table public.cash_confirmation_tokens to service_role;

        -- ---------------------------------------------------------------------------
        -- Create one active token. The advisory lock serializes concurrent status-page
        -- refreshes; older active tokens are revoked first.
        -- ---------------------------------------------------------------------------
        create or replace function public.create_cash_confirmation_token(
          p_tenant_id uuid,
          p_order_id uuid,
          p_payment_id uuid,
          p_token_hash text,
          p_ttl_seconds integer default 900
        )
        returns table (id uuid, expires_at timestamptz)
        language plpgsql
        security definer
        set search_path = public
        as $$
        declare
          v_id uuid;
          v_expires_at timestamptz;
          v_order public.orders%rowtype;
          v_payment public.payments%rowtype;
        begin
          if p_token_hash is null or length(p_token_hash) <> 64 then
            raise exception 'CASH_TOKEN_INVALID';
          end if;

          p_ttl_seconds := least(greatest(coalesce(p_ttl_seconds, 900), 60), 3600);
          perform pg_advisory_xact_lock(hashtext(p_order_id::text));

          select * into v_order
          from public.orders
          where id = p_order_id and tenant_id = p_tenant_id
          for update;

          if not found then
            raise exception 'ORDER_NOT_FOUND';
          end if;
          if v_order.source <> 'self_order' then
            raise exception 'CASH_TOKEN_NOT_ALLOWED';
          end if;

          select * into v_payment
          from public.payments
          where id = p_payment_id and tenant_id = p_tenant_id and order_id = p_order_id
          for update;

          if not found then
            raise exception 'PAYMENT_NOT_FOUND';
          end if;
          if v_payment.payment_method is distinct from 'cash' then
            raise exception 'PAYMENT_NOT_CASH';
          end if;
          if v_payment.status <> 'awaiting_customer' then
            raise exception 'PAYMENT_NOT_AWAITING';
          end if;
          if v_payment.amount_idr <> v_order.total_idr then
            raise exception 'AMOUNT_MISMATCH';
          end if;

          update public.cash_confirmation_tokens
          set revoked_at = now()
          where order_id = p_order_id
            and payment_id = p_payment_id
            and used_at is null
            and revoked_at is null;

          insert into public.cash_confirmation_tokens (
            tenant_id, order_id, payment_id, token_hash, expires_at
          )
          values (
            p_tenant_id,
            p_order_id,
            p_payment_id,
            p_token_hash,
            now() + make_interval(secs => p_ttl_seconds)
          )
          returning id, expires_at into v_id, v_expires_at;

          return query select v_id, v_expires_at;
        end;
        $$;

        revoke all on function public.create_cash_confirmation_token(uuid, uuid, uuid, text, integer)
          from public, anon, authenticated;
        grant execute on function public.create_cash_confirmation_token(uuid, uuid, uuid, text, integer)
          to service_role;

        -- ---------------------------------------------------------------------------
        -- Atomically validate and consume a cash token, then settle the cash payment.
        -- The order row is locked first so two concurrent scans cannot both settle.
        -- ---------------------------------------------------------------------------
        create or replace function public.confirm_cash_payment(
          p_tenant_id uuid,
          p_token_hash text,
          p_device_id uuid,
          p_device_name text,
          p_actor_user_id uuid default null
        )
        returns table (
          payment_id uuid,
          order_id uuid,
          order_number text,
          total_idr bigint,
          payment_status text,
          order_status text,
          cash_token_id uuid,
          scanner_device_id uuid,
          actor_user_id uuid
        )
        language plpgsql
        security definer
        set search_path = public
        as $$
        declare
          v_token public.cash_confirmation_tokens%rowtype;
          v_order public.orders%rowtype;
          v_payment public.payments%rowtype;
        begin
          if p_token_hash is null or length(p_token_hash) <> 64 then
            raise exception 'CASH_TOKEN_INVALID';
          end if;

          select * into v_token
          from public.cash_confirmation_tokens
          where token_hash = p_token_hash and tenant_id = p_tenant_id
          limit 1;

          if not found then
            raise exception 'CASH_TOKEN_INVALID';
          end if;

          select * into v_order
          from public.orders
          where id = v_token.order_id and tenant_id = p_tenant_id
          for update;

          if not found then
            raise exception 'ORDER_NOT_FOUND';
          end if;
          if v_order.status = 'cancelled' then
            raise exception 'ORDER_CANCELLED';
          end if;

          select * into v_payment
          from public.payments
          where id = v_token.payment_id
            and tenant_id = p_tenant_id
            and order_id = v_order.id
          for update;

          if not found then
            raise exception 'PAYMENT_NOT_FOUND';
          end if;
          if v_payment.payment_method is distinct from 'cash' then
            raise exception 'PAYMENT_NOT_CASH';
          end if;
          if v_payment.status <> 'awaiting_customer' then
            raise exception 'PAYMENT_NOT_AWAITING';
          end if;
          if v_payment.amount_idr <> v_order.total_idr then
            raise exception 'AMOUNT_MISMATCH';
          end if;
          if v_order.paid_at is not null then
            raise exception 'ORDER_ALREADY_PAID';
          end if;
          if v_token.used_at is not null then
            raise exception 'CASH_TOKEN_ALREADY_USED';
          end if;
          if v_token.revoked_at is not null then
            raise exception 'CASH_TOKEN_REVOKED';
          end if;
          if v_token.expires_at <= now() then
            raise exception 'CASH_TOKEN_EXPIRED';
          end if;

          update public.cash_confirmation_tokens
          set used_at = now(),
              last_scanned_at = now(),
              scan_count = scan_count + 1
          where id = v_token.id
            and used_at is null
            and revoked_at is null
            and expires_at > now()
          returning * into v_token;

          if not found then
            raise exception 'CASH_TOKEN_ALREADY_USED';
          end if;

          update public.cash_confirmation_tokens
          set revoked_at = now()
          where order_id = v_order.id
            and payment_id = v_payment.id
            and id <> v_token.id
            and used_at is null
            and revoked_at is null;

          perform public.settle_order_payment(
            p_tenant_id,
            v_order.id,
            v_payment.id,
            'manual',
            'scanner-cash:' || v_token.id::text,
            'cash',
            'cash-confirm:' || v_token.id::text,
            p_actor_user_id,
            jsonb_build_object(
              'confirmed_via', 'scanner',
              'cash_token_id', v_token.id,
              'scanner_device_id', p_device_id,
              'scanner_device_name', p_device_name
            )
          );

          insert into public.audit_logs (
            actor_user_id,
            tenant_id,
            action,
            target_type,
            target_id,
            metadata_redacted
          ) values (
            p_actor_user_id,
            p_tenant_id,
            'payment.cash_confirmed',
            'payment',
            v_payment.id::text,
            jsonb_build_object(
              'order_id', v_order.id,
              'payment_id', v_payment.id,
              'cash_token_id', v_token.id,
              'scanner_device_id', p_device_id,
              'scanner_device_name', p_device_name,
              'amount_idr', v_order.total_idr,
              'payment_status_before', 'awaiting_customer',
              'payment_status_after', 'paid',
              'order_status_before', v_order.status,
              'order_status_after', v_order.status
            )
          );

          return query
          select
            v_payment.id,
            v_order.id,
            v_order.order_number,
            v_order.total_idr,
            'paid',
            v_order.status,
            v_token.id,
            p_device_id,
            p_actor_user_id;
        end;
        $$;

        revoke all on function public.confirm_cash_payment(uuid, text, uuid, text, uuid)
          from public, anon, authenticated;
        grant execute on function public.confirm_cash_payment(uuid, text, uuid, text, uuid)
          to service_role;