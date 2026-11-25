-- =============================================================================
-- Data-subject requests (DPDP: access/export and erasure).
-- Users create requests only through public.request_account_deletion();
-- they can read their own requests. Processing is done by a platform admin
-- (MFA session) and is audited. Export itself is served live by the app from
-- the user's own RLS-protected data; it is logged here for the record.
-- =============================================================================

create table public.data_requests (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('export', 'erasure')),
  status       text not null default 'received' check (status in ('received', 'in_progress', 'completed', 'rejected')),
  reason       text check (char_length(reason) <= 500),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolved_by  uuid references public.profiles(id)
);
create index data_requests_user_idx on public.data_requests(user_id, created_at desc);
create index data_requests_open_idx on public.data_requests(status) where status in ('received', 'in_progress');

alter table public.data_requests enable row level security;
revoke all on public.data_requests from anon, authenticated;
grant select on public.data_requests to authenticated;

create policy data_requests_select on public.data_requests for select to authenticated using (
  user_id = (select auth.uid()) or (select private.has_permission('roles.manage'))
);

-- Record a request (export or erasure). One open erasure request at a time.
create or replace function private.create_data_request(p_kind text, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  rid uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_kind not in ('export', 'erasure') then
    raise exception 'unknown request kind' using errcode = '22023';
  end if;
  if p_kind = 'erasure' then
    select id into rid from public.data_requests
      where user_id = uid and kind = 'erasure' and status in ('received', 'in_progress');
    if rid is not null then
      return rid;  -- already requested; idempotent
    end if;
  end if;
  insert into public.data_requests (user_id, kind, reason)
    values (uid, p_kind, nullif(left(trim(coalesce(p_reason, '')), 500), ''))
    returning id into rid;
  perform private.log_audit('data_request.' || p_kind, 'data_request', rid::text);
  return rid;
end;
$$;

create or replace function public.create_data_request(p_kind text, p_reason text default null)
returns uuid language sql security invoker set search_path = '' as $$
  select private.create_data_request(p_kind, p_reason);
$$;

revoke all on function private.create_data_request(text, text) from public, anon;
revoke all on function public.create_data_request(text, text) from public, anon;
grant execute on function private.create_data_request(text, text) to authenticated;
grant execute on function public.create_data_request(text, text) to authenticated;
