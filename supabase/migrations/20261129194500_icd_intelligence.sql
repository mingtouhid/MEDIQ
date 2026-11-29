-- =============================================================================
-- M2 ICD-11 Intelligence & Knowledge Versioning (Blueprint §15 Domain C, §27).
-- Tables:
--   * public.icd_releases         — tracked WHO ICD-11 releases
--   * public.icd_coding_sessions  — clinician coding sessions (owner-only RLS)
--   * public.icd_coding_results   — selected codes + structured postcoordination
-- Editorial RPC:
--   * private.editor_set_topic_icd / public.editor_set_topic_icd
--   * private.editor_reopen_topic / public.editor_reopen_topic (version bump)
-- =============================================================================

create table public.icd_releases (
  release_id  text primary key check (release_id ~ '^\d{4}-\d{2}$'),
  title       text not null check (char_length(title) between 2 and 120),
  is_active   boolean not null default true,
  released_at date,
  created_at  timestamptz not null default now()
);

insert into public.icd_releases (release_id, title, is_active, released_at) values
  ('2026-01', 'WHO ICD-11 MMS · 2026-01', true,  '2026-01-01'),
  ('2025-01', 'WHO ICD-11 MMS · 2025-01', true,  '2025-01-01'),
  ('2024-01', 'WHO ICD-11 MMS · 2024-01', true,  '2024-01-01')
on conflict (release_id) do nothing;

create table public.icd_coding_sessions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  case_id    uuid,
  release_id text not null default '2026-01' references public.icd_releases(release_id),
  language   text not null default 'en' check (language in ('en')),
  title      text not null check (char_length(title) between 1 and 200),
  notes      text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index icd_coding_sessions_owner_idx on public.icd_coding_sessions(owner_id, updated_at desc);

create trigger icd_coding_sessions_touch before update on public.icd_coding_sessions
  for each row execute function private.touch_updated_at();

create table public.icd_coding_results (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.icd_coding_sessions(id) on delete cascade,
  owner_id           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  release_id         text not null references public.icd_releases(release_id),
  language           text not null default 'en' check (language in ('en')),
  entity_key         text not null check (entity_key ~ '^\d{1,12}(\/(unspecified|other))?$'),
  entity_uri         text not null check (char_length(entity_uri) between 5 and 500),
  foundation_uri     text check (char_length(foundation_uri) <= 500),
  code               text check (char_length(code) <= 80),
  title              text not null check (char_length(title) between 1 and 300),
  postcoordination   jsonb not null default '{}'::jsonb,
  cluster_code       text check (char_length(cluster_code) <= 200),
  clinician_verified boolean not null default false,
  source_kind        text not null default 'official' check (source_kind in ('official', 'test')),
  created_at         timestamptz not null default now()
);
create index icd_coding_results_session_idx on public.icd_coding_results(session_id, created_at desc);
create index icd_coding_results_owner_idx on public.icd_coding_results(owner_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Grants & RLS (owner-only; admins excluded from private coding sessions)
-- ---------------------------------------------------------------------------
alter table public.icd_releases enable row level security;
alter table public.icd_coding_sessions enable row level security;
alter table public.icd_coding_results enable row level security;

revoke all on public.icd_releases, public.icd_coding_sessions, public.icd_coding_results from anon, authenticated;
grant select on public.icd_releases to authenticated;
grant select, insert, update, delete on public.icd_coding_sessions to authenticated;
grant select, insert, update, delete on public.icd_coding_results to authenticated;

create policy icd_releases_read on public.icd_releases for select to authenticated using (true);

create policy icd_coding_sessions_owner_all on public.icd_coding_sessions for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy icd_coding_results_owner_select on public.icd_coding_results for select to authenticated
  using (owner_id = (select auth.uid()));

create policy icd_coding_results_owner_insert on public.icd_coding_results for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.icd_coding_sessions s
    where s.id = icd_coding_results.session_id and s.owner_id = (select auth.uid())
  )
);

create policy icd_coding_results_owner_update on public.icd_coding_results for update to authenticated
using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.icd_coding_sessions s
    where s.id = icd_coding_results.session_id and s.owner_id = (select auth.uid())
  )
);

create policy icd_coding_results_owner_delete on public.icd_coding_results for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Editorial helpers: attach linked ICD-11 entities & start new draft version
-- ---------------------------------------------------------------------------
create or replace function private.editor_set_topic_icd(
  p_topic_id uuid,
  p_linked_icd jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.has_permission('content.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_linked_icd, '[]'::jsonb)) <> 'array' then
    raise exception 'linked ICD payload must be an array' using errcode = '22023';
  end if;

  select status into v_status from public.topics where id = p_topic_id for update;
  if not found then
    raise exception 'topic not found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'submitted') then
    raise exception 'linked ICD entities can only be edited on draft or submitted topics' using errcode = '22023';
  end if;

  update public.topics set linked_icd_entities = coalesce(p_linked_icd, '[]'::jsonb) where id = p_topic_id;
end;
$$;

create or replace function private.editor_reopen_topic(
  p_topic_id uuid,
  p_note text default null
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_status text;
  v_version integer;
begin
  if not private.has_permission('content.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select status, current_version into v_status, v_version
  from public.topics where id = p_topic_id for update;
  if not found then
    raise exception 'topic not found' using errcode = 'P0002';
  end if;
  if v_status not in ('published', 'approved', 'archived') then
    raise exception 'only published, approved or archived topics can be reopened for a new revision' using errcode = '22023';
  end if;

  v_version := v_version + 1;
  update public.topics
  set status = 'draft', current_version = v_version
  where id = p_topic_id;

  insert into public.content_reviews (topic_id, version, from_status, to_status, actor_id, note)
  values (p_topic_id, v_version, v_status, 'draft', uid, coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Reopened for revision'));

  perform private.log_audit('topic.reopened', 'topic', p_topic_id::text, jsonb_build_object('new_version', v_version));
  return v_version;
end;
$$;

create or replace function public.editor_set_topic_icd(p_topic_id uuid, p_linked_icd jsonb)
returns void language sql security invoker set search_path = '' as $$
  select private.editor_set_topic_icd(p_topic_id, p_linked_icd);
$$;

create or replace function public.editor_reopen_topic(p_topic_id uuid, p_note text default null)
returns integer language sql security invoker set search_path = '' as $$
  select private.editor_reopen_topic(p_topic_id, p_note);
$$;

revoke all on function private.editor_set_topic_icd(uuid, jsonb),
  private.editor_reopen_topic(uuid, text),
  public.editor_set_topic_icd(uuid, jsonb),
  public.editor_reopen_topic(uuid, text) from public, anon;

grant execute on function private.editor_set_topic_icd(uuid, jsonb),
  private.editor_reopen_topic(uuid, text),
  public.editor_set_topic_icd(uuid, jsonb),
  public.editor_reopen_topic(uuid, text) to authenticated;
