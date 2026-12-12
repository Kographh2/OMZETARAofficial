-- Staff profile synchronization hardening (additive).
--
-- Root cause fixed here:
--   * public.staff_profiles.user_id was nullable and had no unique constraint on
--     (tenant_id, user_id), so the server action's upsert(..., { onConflict:
--     "tenant_id,user_id" }) failed with 42P10 ("no unique or exclusion constraint
--     matching the ON CONFLICT specification").
--   * The action then deleted the freshly invited auth user, even though the
--     invitation email had already been sent, and reported "Undangan dibatalkan".
--
-- This migration makes the auth-user link mandatory and unique, and provides one
-- atomic RPC that writes tenant membership + staff profile together. The server
-- action calls this RPC and never deletes an invited auth user when a follow-up
-- write fails, so the delivered invitation can be synced again without a new email.

-- Orphan staff rows have no auth user and cannot be linked to a membership.
delete from public.staff_profiles where user_id is null;

-- Guard against pre-existing duplicates before adding the constraint.
delete from public.staff_profiles a
using public.staff_profiles b
where a.tenant_id = b.tenant_id
  and a.user_id = b.user_id
  and a.id > b.id;

alter table public.staff_profiles
  alter column user_id set not null;

alter table public.staff_profiles
  add constraint staff_profiles_tenant_user_key unique (tenant_id, user_id);

-- Atomic upsert of the membership (access) and the staff profile (identity).
-- Called only by the server service role; never exposed to browsers.
create or replace function public.sync_staff_member(
  p_tenant_id uuid,
  p_user_id uuid,
  p_display_name text,
  p_role public.tenant_role,
  p_branch_id uuid,
  p_is_active boolean default true
)
returns public.staff_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.staff_profiles;
begin
  if p_tenant_id is null or p_user_id is null then
    raise exception 'TENANT_AND_USER_REQUIRED';
  end if;
  if p_display_name is null or btrim(p_display_name) = '' then
    raise exception 'DISPLAY_NAME_REQUIRED';
  end if;

  insert into public.tenant_memberships (tenant_id, user_id, role, is_active)
  values (p_tenant_id, p_user_id, p_role, p_is_active)
  on conflict (tenant_id, user_id) do update
    set role = excluded.role,
        is_active = excluded.is_active;

  insert into public.staff_profiles (
    tenant_id,
    user_id,
    display_name,
    role,
    branch_id,
    is_active
  )
  values (
    p_tenant_id,
    p_user_id,
    btrim(p_display_name),
    p_role,
    p_branch_id,
    p_is_active
  )
  on conflict (tenant_id, user_id) do update
    set display_name = excluded.display_name,
        role = excluded.role,
        branch_id = excluded.branch_id,
        is_active = excluded.is_active
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.sync_staff_member(uuid, uuid, text, public.tenant_role, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.sync_staff_member(uuid, uuid, text, public.tenant_role, uuid, boolean)
  to service_role;