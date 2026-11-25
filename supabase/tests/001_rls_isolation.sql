-- =============================================================================
-- RLS isolation suite (brief section 19.2). Any failed check raises an
-- exception and the runner exits non-zero. Queries run as the real
-- `authenticated` / `anon` roles with JWT claims set exactly as PostgREST does.
-- =============================================================================
\set ON_ERROR_STOP on

create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

-- Runs `sql` and returns true if it raised an error (used for "must be refused" checks).
create or replace function pg_temp.fails(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;

create or replace function pg_temp.as_user(uid text, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', false);
  execute 'set role anon';
end $$;

create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', false);
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''

-- ---------------------------------------------------------------------------
-- Fixtures (superuser): A and B residents, C platform admin; org 1 = A, org 2 = B.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values (:A, 'a@example.test'), (:B, 'b@example.test'), (:C, 'c@example.test');
select pg_temp.ok((select count(*) = 3 from public.profiles), 'signup trigger creates one profile per user');

insert into public.user_roles (user_id, role_key) values (:A, 'resident'), (:B, 'resident'), (:C, 'platform_admin');
insert into public.organizations (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'Org One'), ('10000000-0000-0000-0000-000000000002', 'Org Two');
insert into public.organization_members (organization_id, user_id) values
  ('10000000-0000-0000-0000-000000000001', :A), ('10000000-0000-0000-0000-000000000002', :B);

-- ---------------------------------------------------------------------------
-- 0. Structural: every table in public has RLS on (including future ones).
-- ---------------------------------------------------------------------------
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
create table public.zz_forgot_rls (id int);
select pg_temp.ok((select relrowsecurity from pg_class where oid = 'public.zz_forgot_rls'::regclass),
  'event trigger switches RLS on for a table created without it');
drop table public.zz_forgot_rls;

-- ---------------------------------------------------------------------------
-- 1. Notes: user A cannot read, change or delete user B's notes.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.notes (title, body) values ('B private', 'only B');
select pg_temp.ok((select owner_id from public.notes limit 1) = :B::uuid, 'owner_id defaults to the caller');

select pg_temp.as_user(:A);
insert into public.notes (title, body) values ('A private', 'only A');
select pg_temp.ok((select count(*) = 1 from public.notes), 'A sees only own notes');
select pg_temp.ok((select count(*) = 0 from public.notes where title = 'B private'), 'A cannot read B''s note');
update public.notes set body = 'hacked' where title = 'B private';
delete from public.notes where title = 'B private';
select pg_temp.ok(pg_temp.fails($$insert into public.notes (owner_id, title) values ('00000000-0000-0000-0000-00000000000b', 'planted')$$),
  'A cannot insert a note owned by B');
select pg_temp.ok(pg_temp.fails($$update public.notes set owner_id = '00000000-0000-0000-0000-00000000000b' where title = 'A private'$$),
  'A cannot hand a note over to B');

select pg_temp.as_admin();
select pg_temp.ok((select body = 'only B' from public.notes where title = 'B private'), 'B''s note unchanged and not deleted by A');

-- ---------------------------------------------------------------------------
-- 2. Platform admin cannot read private notes (stricter than brief; report section 6).
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.notes), 'platform admin (MFA) cannot read anyone''s notes');

-- ---------------------------------------------------------------------------
-- 3. Bookmarks isolation.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.bookmarks (kind, ref, label) values ('topic', 'psychosis', 'Psychosis');
select pg_temp.as_user(:A);
select pg_temp.ok((select count(*) = 0 from public.bookmarks), 'A cannot read B''s bookmarks');

-- ---------------------------------------------------------------------------
-- 4. Organisations: member of org 1 cannot see org 2 or its members' profiles.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:A);
select pg_temp.ok((select count(*) = 1 from public.organizations), 'A sees only own organisation');
select pg_temp.ok((select count(*) = 0 from public.organization_members where organization_id = '10000000-0000-0000-0000-000000000002'),
  'A cannot list members of another organisation');
select pg_temp.ok((select count(*) = 1 from public.profiles), 'A sees only own profile (no shared org with B)');

-- ---------------------------------------------------------------------------
-- 5. Ordinary users cannot perform admin operations.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:A);
select pg_temp.ok(public.has_permission('admin.access') = false, 'resident lacks admin.access');
select pg_temp.ok(pg_temp.fails($$select public.admin_set_role('00000000-0000-0000-0000-00000000000a', 'platform_admin', true)$$),
  'resident cannot grant themselves platform_admin');
select pg_temp.ok(pg_temp.fails($$insert into public.user_roles (user_id, role_key) values ('00000000-0000-0000-0000-00000000000a', 'platform_admin')$$),
  'resident cannot insert into user_roles directly');
select pg_temp.ok(pg_temp.fails($$update public.profiles set verified_clinician = true where id = '00000000-0000-0000-0000-00000000000a'$$),
  'user cannot mark themselves as a verified clinician');
select pg_temp.ok(pg_temp.fails($$insert into public.audit_events (action, resource_type) values ('fake', 'x')$$),
  'user cannot write audit events directly');
select pg_temp.ok(pg_temp.fails($$delete from public.audit_events$$), 'user cannot delete audit events');
select pg_temp.ok(pg_temp.fails($$update public.audit_events set action = 'x'$$), 'user cannot alter audit events');

-- ---------------------------------------------------------------------------
-- 6. Onboarding: self-service roles only; required consents enforced.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
select pg_temp.ok(pg_temp.fails($$select public.complete_onboarding('Dr B', array['platform_admin'], 'psychiatry', null, null, 'en', '{}', '{"privacy_notice":true,"no_patient_identifiers":true}')$$),
  'onboarding refuses a privileged role');
select pg_temp.ok(pg_temp.fails($$select public.complete_onboarding('Dr B', array['resident'], 'psychiatry', null, null, 'en', '{}', '{"privacy_notice":true}')$$),
  'onboarding refuses missing consent');
select public.complete_onboarding('Dr B', array['resident','specialist'], 'psychiatry', 2::smallint, 'Test Hospital', 'en', array['Psychosis'], '{"privacy_notice":true,"no_patient_identifiers":true,"product_emails":false}');
select pg_temp.ok((select onboarded_at is not null from public.profiles where id = :B::uuid), 'onboarding completes for valid input');
select pg_temp.ok((select count(*) = 2 from public.user_roles where user_id = :B::uuid), 'onboarding adds self-service roles');
select pg_temp.ok((select count(*) = 3 from public.consents), 'consents recorded (B sees own only)');
select pg_temp.ok((select count(*) >= 1 from public.audit_events where action = 'onboarding.completed'), 'onboarding is audited and visible to its actor');

-- ---------------------------------------------------------------------------
-- 7. MFA: admin permissions count only in an aal2 session.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:C, 'aal1');
select pg_temp.ok(public.has_permission('admin.access') = false, 'platform admin WITHOUT MFA has no admin permission');
select pg_temp.ok(pg_temp.fails($$select public.admin_set_role('00000000-0000-0000-0000-00000000000a', 'faculty_editor', true)$$),
  'platform admin without MFA cannot grant roles');
select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok(public.has_permission('admin.access') = true, 'platform admin WITH MFA has admin permission');
select public.admin_set_role(:A::uuid, 'faculty_editor', true);
select pg_temp.ok((select count(*) >= 1 from public.audit_events where action = 'role.granted'), 'privileged role change produces an audit event');

-- ---------------------------------------------------------------------------
-- 8. Anonymous users get nothing.
-- ---------------------------------------------------------------------------
select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.notes limit 1$$), 'anon cannot read notes');
select pg_temp.ok(pg_temp.fails($$select 1 from public.profiles limit 1$$), 'anon cannot read profiles');
select pg_temp.ok(pg_temp.fails($$select public.has_permission('admin.access')$$), 'anon cannot call has_permission');
select pg_temp.ok(pg_temp.fails($$select private.has_permission('admin.access')$$), 'anon cannot reach the private schema');

select pg_temp.as_admin();
\echo 'ALL RLS CHECKS PASSED'
