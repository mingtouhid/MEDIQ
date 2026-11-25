-- =============================================================================
-- MEDIQ M1 foundation: identity, roles/permissions, consents, audit, workspace.
-- Conventions (docs/database.md):
--   * Browser-reachable tables live in `public` and ALWAYS have RLS enabled.
--   * SECURITY DEFINER helpers live in `private`, which the API never exposes.
--   * All timestamps are timestamptz (UTC); the UI shows IST.
--   * anon gets nothing; authenticated gets only what each policy allows.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Safety net: every new table in `public` gets RLS switched on automatically,
-- so a forgotten `enable row level security` fails closed (risk R4).
-- ---------------------------------------------------------------------------
create or replace function private.enforce_rls_on_new_tables()
returns event_trigger
language plpgsql
as $$
declare
  obj record;
begin
  for obj in select * from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and schema_name = 'public'
  loop
    execute format('alter table %s enable row level security', obj.object_identity);
  end loop;
end;
$$;

drop event trigger if exists mediq_enforce_rls;
create event trigger mediq_enforce_rls on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.enforce_rls_on_new_tables();

create or replace function private.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Roles and permissions (granular RBAC; brief 2.2)
-- ---------------------------------------------------------------------------
create table public.roles (
  key           text primary key check (key ~ '^[a-z_]+$'),
  label         text not null,
  self_service  boolean not null default false,  -- may a user give it to themselves at onboarding?
  requires_mfa  boolean not null default false   -- permissions only count in an aal2 session
);

create table public.permissions (
  key         text primary key check (key ~ '^[a-z_]+(\.[a-z_]+)+$'),
  description text not null
);

create table public.role_permissions (
  role_key       text not null references public.roles(key) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

insert into public.roles (key, label, self_service, requires_mfa) values
  ('resident',           'Postgraduate resident', true,  false),
  ('specialist',         'Practising specialist', true,  false),
  ('faculty_editor',     'Faculty / content editor', false, true),
  ('organization_admin', 'Organisation administrator', false, true),
  ('platform_admin',     'Platform administrator', false, true);

insert into public.permissions (key, description) values
  ('workspace.use',        'Use the personal workspace'),
  ('clinical.use',         'Use clinical tools on own cases'),
  ('learning.use',         'Use learning features'),
  ('content.edit',         'Draft and edit curated content'),
  ('content.approve',      'Approve curated content written by someone else'),
  ('org.manage_members',   'Manage members of own organisation'),
  ('roles.manage',         'Grant and revoke privileged roles'),
  ('admin.access',         'Open the administration area'),
  ('audit.read_all',       'Read all audit events');

insert into public.role_permissions (role_key, permission_key) values
  ('resident','workspace.use'), ('resident','clinical.use'), ('resident','learning.use'),
  ('specialist','workspace.use'), ('specialist','clinical.use'), ('specialist','learning.use'),
  ('faculty_editor','workspace.use'), ('faculty_editor','content.edit'), ('faculty_editor','content.approve'),
  ('organization_admin','workspace.use'), ('organization_admin','org.manage_members'), ('organization_admin','admin.access'),
  ('platform_admin','workspace.use'), ('platform_admin','roles.manage'), ('platform_admin','admin.access'), ('platform_admin','audit.read_all');

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users) and user roles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  display_name       text check (char_length(display_name) between 1 and 80),
  specialty          text not null default 'psychiatry',
  training_year      smallint check (training_year between 1 and 6),
  institution        text check (char_length(institution) <= 120),
  preferred_language text not null default 'en',
  interests          text[] not null default '{}' check (cardinality(interests) <= 12),
  verified_clinician boolean not null default false,  -- set only by a future verification process
  onboarded_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create table public.user_roles (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role_key   text not null references public.roles(key),
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_key)
);
create index user_roles_role_idx on public.user_roles(role_key);

-- ---------------------------------------------------------------------------
-- Organisations (foundation only; institution is optional for users)
-- ---------------------------------------------------------------------------
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 160),
  created_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  member_role     text not null default 'member' check (member_role in ('member','admin')),
  joined_at       timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members(user_id);

-- ---------------------------------------------------------------------------
-- Consents (append-only record; DPDP notice/consent evidence)
-- ---------------------------------------------------------------------------
create table public.consents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  purpose     text not null,
  version     text not null,
  granted     boolean not null,
  recorded_at timestamptz not null default now()
);
create index consents_user_idx on public.consents(user_id, purpose, recorded_at desc);

-- ---------------------------------------------------------------------------
-- Audit events (append-only; written only through private.log_audit)
-- ---------------------------------------------------------------------------
create table public.audit_events (
  id            bigint generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  actor_id      uuid references public.profiles(id) on delete set null,
  action        text not null,
  resource_type text not null,
  resource_id   text,
  organization_id uuid references public.organizations(id) on delete set null,
  metadata      jsonb not null default '{}'::jsonb   -- never clinical content
);
create index audit_events_actor_idx on public.audit_events(actor_id, occurred_at desc);
create index audit_events_time_idx on public.audit_events(occurred_at desc);

-- ---------------------------------------------------------------------------
-- Workspace: notes and bookmarks (owner-only)
-- ---------------------------------------------------------------------------
create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  body       text not null default '' check (char_length(body) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_owner_idx on public.notes(owner_id, updated_at desc);
create trigger notes_touch before update on public.notes
  for each row execute function private.touch_updated_at();

create table public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('topic','icd_entity','drug','pathway','tool','note')),
  ref        text not null check (char_length(ref) <= 500),
  label      text not null check (char_length(label) <= 200),
  created_at timestamptz not null default now(),
  unique (owner_id, kind, ref)
);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER, fixed search_path, private schema)
-- ---------------------------------------------------------------------------

-- Is the current session at MFA level aal2?
create or replace function private.session_is_aal2()
returns boolean language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- Does the current user hold `perm`? Permissions from MFA-only roles count only in aal2 sessions.
create or replace function private.has_permission(perm text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.key = ur.role_key
    join public.role_permissions rp on rp.role_key = ur.role_key
    where ur.user_id = (select auth.uid())
      and rp.permission_key = perm
      and (not r.requires_mfa or private.session_is_aal2())
  );
$$;

create or replace function private.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members m where m.organization_id = org and m.user_id = (select auth.uid()));
$$;

create or replace function private.is_org_admin(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.member_role = 'admin'
  ) and private.session_is_aal2();
$$;

create or replace function private.log_audit(p_action text, p_resource_type text, p_resource_id text default null, p_metadata jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_events (actor_id, action, resource_type, resource_id, metadata)
  values ((select auth.uid()), p_action, p_resource_type, p_resource_id, coalesce(p_metadata, '{}'::jsonb));
$$;

-- Public RPC wrapper so the app can ask "may I?" (returns only a boolean about the caller).
create or replace function public.has_permission(perm text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.has_permission(perm);
$$;

-- Create a profile row whenever a user signs up.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.audit_events (actor_id, action, resource_type, resource_id)
    values (new.id, 'account.created', 'profile', new.id::text);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Onboarding: one transaction; users may only give themselves self-service roles.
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

-- Privileged role management (platform_admin in an MFA session only; audited).
create or replace function public.admin_set_role(p_user uuid, p_role text, p_grant boolean)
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

-- ---------------------------------------------------------------------------
-- Grants: anon gets nothing. authenticated gets table privileges that RLS then narrows.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;
revoke all on all functions in schema private from public, anon;

grant select on public.roles, public.permissions, public.role_permissions to authenticated;
grant select, update (display_name, institution, preferred_language, interests, training_year) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.organizations, public.organization_members to authenticated;
grant select on public.consents to authenticated;
grant select on public.audit_events to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, delete on public.bookmarks to authenticated;

grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.complete_onboarding(text, text[], text, smallint, text, text, text[], jsonb) to authenticated;
grant execute on function public.admin_set_role(uuid, text, boolean) to authenticated;
grant execute on function private.has_permission(text), private.is_org_member(uuid), private.is_org_admin(uuid), private.session_is_aal2() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security policies (matrix: docs/rls-matrix.md)
-- ---------------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.consents enable row level security;
alter table public.audit_events enable row level security;
alter table public.notes enable row level security;
alter table public.bookmarks enable row level security;

-- Reference data: any signed-in user may read.
create policy roles_read on public.roles for select to authenticated using (true);
create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

-- Profiles: own row; org members see each other's rows; platform admins (MFA) see all.
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or exists (
    select 1 from public.organization_members mine
    join public.organization_members theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = profiles.id
  )
  or (select private.has_permission('roles.manage'))
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- User roles: read own; role admins read all. Writes only through admin_set_role / complete_onboarding.
create policy user_roles_select on public.user_roles for select to authenticated using (
  user_id = (select auth.uid()) or (select private.has_permission('roles.manage'))
);

-- Organisations: members read their own organisations.
create policy organizations_select on public.organizations for select to authenticated using (
  (select private.is_org_member(id)) or (select private.has_permission('roles.manage'))
);
create policy organization_members_select on public.organization_members for select to authenticated using (
  user_id = (select auth.uid()) or (select private.is_org_member(organization_id))
);

-- Consents: own only (append-only, written by complete_onboarding).
create policy consents_select_own on public.consents for select to authenticated using (user_id = (select auth.uid()));

-- Audit: own events; full read for audit.read_all (platform admin, MFA). No insert/update/delete for anyone via the API.
create policy audit_select on public.audit_events for select to authenticated using (
  actor_id = (select auth.uid()) or (select private.has_permission('audit.read_all'))
);

-- Notes and bookmarks: owner only. Admins are deliberately NOT given access (report section 6).
create policy notes_owner_all on public.notes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy bookmarks_owner_all on public.bookmarks for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
