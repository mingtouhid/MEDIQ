-- =============================================================================
-- M1 close-out: user preferences and admin DPDP request resolution.
-- Follows CLAUDE.md rules 1–2: RLS on public tables, SECURITY DEFINER in
-- private schema with fixed search_path, explicit auth checks.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- User preferences (1:1 with profiles, owner-only CRUD)
-- ---------------------------------------------------------------------------
create table public.user_preferences (
  user_id                uuid primary key references public.profiles(id) on delete cascade,
  default_knowledge_mode text not null default 'clinical' check (default_knowledge_mode in ('clinical', 'academic')),
  compact_density        boolean not null default false,
  confirm_before_ai      boolean not null default true,
  updated_at             timestamptz not null default now()
);

create trigger user_preferences_touch before update on public.user_preferences
  for each row execute function private.touch_updated_at();

alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from anon, authenticated;
grant select, insert, update on public.user_preferences to authenticated;

create policy user_preferences_owner_select on public.user_preferences
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_preferences_owner_insert on public.user_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_preferences_owner_update on public.user_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Admin DPDP data-request resolution (platform_admin in MFA aal2 session only)
-- ---------------------------------------------------------------------------
create or replace function private.admin_resolve_data_request(
  p_request_id uuid,
  p_status text,
  p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_kind text;
  v_prev text;
begin
  if not private.has_permission('roles.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_status not in ('in_progress', 'completed', 'rejected') then
    raise exception 'invalid request status' using errcode = '22023';
  end if;

  select kind, status into v_kind, v_prev
  from public.data_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'data request not found' using errcode = 'P0002';
  end if;

  update public.data_requests
  set
    status = p_status,
    resolved_at = case when p_status in ('completed', 'rejected') then now() else null end,
    resolved_by = case when p_status in ('completed', 'rejected') then uid else null end
  where id = p_request_id;

  perform private.log_audit(
    'data_request.' || p_status,
    'data_request',
    p_request_id::text,
    jsonb_build_object(
      'kind', v_kind,
      'previous_status', v_prev,
      'has_note', nullif(trim(coalesce(p_note, '')), '') is not null
    )
  );
end;
$$;

create or replace function public.admin_resolve_data_request(
  p_request_id uuid,
  p_status text,
  p_note text default null
) returns void
language sql security invoker set search_path = ''
as $$
  select private.admin_resolve_data_request(p_request_id, p_status, p_note);
$$;

revoke all on function private.admin_resolve_data_request(uuid, text, text) from public, anon;
revoke all on function public.admin_resolve_data_request(uuid, text, text) from public, anon;
grant execute on function private.admin_resolve_data_request(uuid, text, text) to authenticated;
grant execute on function public.admin_resolve_data_request(uuid, text, text) to authenticated;
