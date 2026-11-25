-- =============================================================================
-- Security advisor follow-up (2026-11-25):
-- 1. Pin search_path on the remaining helper functions (lint 0011).
-- 2. Move the two privileged RPCs' SECURITY DEFINER bodies into `private`
--    (CLAUDE.md rule 2, lint 0029). The public functions become thin
--    SECURITY INVOKER wrappers with the same signature, so the app is unchanged.
-- =============================================================================

alter function private.enforce_rls_on_new_tables() set search_path = '';
alter function private.touch_updated_at() set search_path = '';
alter function private.session_is_aal2() set search_path = '';

create or replace function private.complete_onboarding(
  p_display_name text,
  p_roles text[],
  p_specialty text,
  p_training_year smallint,
  p_institution text,
  p_preferred_language text,
  p_interests text[],
  p_consents jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  bad text;
  c record;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_roles is null or cardinality(p_roles) = 0 then
    raise exception 'at least one role is required' using errcode = '22023';
  end if;
  select role into bad from unnest(p_roles) as role
    where role not in (select key from public.roles where self_service) limit 1;
  if bad is not null then
    raise exception 'role % cannot be self-assigned', bad using errcode = '42501';
  end if;
  if coalesce((p_consents ->> 'privacy_notice')::boolean, false) is not true
     or coalesce((p_consents ->> 'no_patient_identifiers')::boolean, false) is not true then
    raise exception 'required consents missing' using errcode = '22023';
  end if;

  update public.profiles set
    display_name = p_display_name,
    specialty = coalesce(p_specialty, 'psychiatry'),
    training_year = p_training_year,
    institution = nullif(trim(p_institution), ''),
    preferred_language = coalesce(p_preferred_language, 'en'),
    interests = coalesce(p_interests, '{}'),
    onboarded_at = coalesce(onboarded_at, now())
  where id = uid;

  insert into public.user_roles (user_id, role_key, granted_by)
    select uid, r, uid from unnest(p_roles) as r
    on conflict do nothing;

  for c in select key, value from jsonb_each(p_consents) loop
    insert into public.consents (user_id, purpose, version, granted)
      values (uid, c.key, '2026-11-draft-1', (c.value)::text::boolean);
  end loop;

  perform private.log_audit('onboarding.completed', 'profile', uid::text, jsonb_build_object('roles', p_roles));
end;
$$;

create or replace function private.admin_set_role(p_user uuid, p_role text, p_grant boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_permission('roles.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_grant then
    insert into public.user_roles (user_id, role_key, granted_by) values (p_user, p_role, (select auth.uid()))
      on conflict do nothing;
  else
    delete from public.user_roles where user_id = p_user and role_key = p_role;
  end if;
  perform private.log_audit(case when p_grant then 'role.granted' else 'role.revoked' end, 'user_role', p_user::text,
    jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.complete_onboarding(
  p_display_name text,
  p_roles text[],
  p_specialty text,
  p_training_year smallint,
  p_institution text,
  p_preferred_language text,
  p_interests text[],
  p_consents jsonb
) returns void
language sql security invoker set search_path = ''
as $$
  select private.complete_onboarding(p_display_name, p_roles, p_specialty, p_training_year,
    p_institution, p_preferred_language, p_interests, p_consents);
$$;

create or replace function public.admin_set_role(p_user uuid, p_role text, p_grant boolean)
returns void language sql security invoker set search_path = '' as $$
  select private.admin_set_role(p_user, p_role, p_grant);
$$;

revoke all on function private.complete_onboarding(text, text[], text, smallint, text, text, text[], jsonb) from public, anon;
revoke all on function private.admin_set_role(uuid, text, boolean) from public, anon;
grant execute on function private.complete_onboarding(text, text[], text, smallint, text, text, text[], jsonb) to authenticated;
grant execute on function private.admin_set_role(uuid, text, boolean) to authenticated;
