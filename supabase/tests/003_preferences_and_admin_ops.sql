-- User preferences and admin data-request resolution isolation checks.
-- Runs after 002_data_requests.sql (same fixtures A, B, C).
\set ON_ERROR_STOP on

create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function pg_temp.fails(sql text) returns boolean language plpgsql as $$
begin execute sql; return false; exception when others then return true; end $$;
create or replace function pg_temp.as_user(uid text, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', '{"role":"anon"}', false); execute 'set role anon'; end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claims', '', false); end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''

-- ---------------------------------------------------------------------------
-- 1. User preferences: owner-only read/insert/update; no cross-user or anon access.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.user_preferences (user_id, default_knowledge_mode, compact_density, confirm_before_ai)
values (:B::uuid, 'academic', true, false);
select pg_temp.ok((select count(*) = 1 from public.user_preferences), 'B can read own preferences');

select pg_temp.as_user(:A);
select pg_temp.ok((select count(*) = 0 from public.user_preferences), 'A cannot read B''s preferences');
select pg_temp.ok(pg_temp.fails($$insert into public.user_preferences (user_id, default_knowledge_mode) values ('00000000-0000-0000-0000-00000000000b', 'clinical')$$),
  'A cannot insert preferences for B');
update public.user_preferences set default_knowledge_mode = 'clinical' where user_id = :B::uuid;

select pg_temp.as_admin();
select pg_temp.ok((select default_knowledge_mode = 'academic' from public.user_preferences where user_id = :B::uuid),
  'B''s preferences remain unchanged by A');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.user_preferences), 'platform admin cannot read B''s preferences');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.user_preferences limit 1$$), 'anon cannot read user_preferences');

-- ---------------------------------------------------------------------------
-- 2. Admin data-request resolution: MFA aal2 platform_admin only.
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
select id as req_id from public.data_requests where user_id = :B::uuid and kind = 'erasure' limit 1 \gset

select pg_temp.as_user(:A);
select pg_temp.ok(pg_temp.fails(format($$select public.admin_resolve_data_request('%s', 'completed', null)$$, :'req_id')),
  'ordinary user cannot resolve a data request');

select pg_temp.as_user(:C, 'aal1');
select pg_temp.ok(pg_temp.fails(format($$select public.admin_resolve_data_request('%s', 'completed', null)$$, :'req_id')),
  'platform admin without MFA cannot resolve a data request');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok(pg_temp.fails(format($$select public.admin_resolve_data_request('%s', 'received', null)$$, :'req_id')),
  'cannot transition back to received status');
select public.admin_resolve_data_request(:'req_id'::uuid, 'in_progress', 'Reviewing deletion');
select pg_temp.ok((select status = 'in_progress' and resolved_at is null from public.data_requests where id = :'req_id'::uuid),
  'admin with MFA can mark request in_progress');
select public.admin_resolve_data_request(:'req_id'::uuid, 'completed', 'Deleted per DPDP');
select pg_temp.ok((select status = 'completed' and resolved_at is not null and resolved_by = :C::uuid from public.data_requests where id = :'req_id'::uuid),
  'admin with MFA can mark request completed with resolver metadata');
select pg_temp.ok((select count(*) = 1 from public.audit_events where action = 'data_request.completed' and resource_id = :'req_id'),
  'completing data request records an audit event');

select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
\echo 'ALL PREFERENCES AND ADMIN OPS CHECKS PASSED'
