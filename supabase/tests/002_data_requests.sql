-- Data-subject requests: isolation and integrity. Runs after 001 (same fixtures).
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

select pg_temp.as_user(:B);
select public.create_data_request('erasure', 'Leaving the programme');
select public.create_data_request('erasure', 'Clicked twice');
select pg_temp.ok((select count(*) = 1 from public.data_requests where kind = 'erasure'), 'second erasure request is idempotent');
select public.create_data_request('export');
select pg_temp.ok((select count(*) = 2 from public.data_requests), 'B sees own two requests');
select pg_temp.ok(pg_temp.fails($$select public.create_data_request('delete_everything')$$), 'unknown request kind is refused');
select pg_temp.ok(pg_temp.fails($$insert into public.data_requests (user_id, kind) values ('00000000-0000-0000-0000-00000000000b', 'export')$$),
  'direct insert is not allowed');
select pg_temp.ok(pg_temp.fails($$update public.data_requests set status = 'completed'$$), 'user cannot mark own request completed');

select pg_temp.as_user(:A);
select pg_temp.ok((select count(*) = 0 from public.data_requests), 'A cannot see B''s requests');

select pg_temp.as_user(:C, 'aal1');
select pg_temp.ok((select count(*) = 0 from public.data_requests), 'admin without MFA cannot see requests');
select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 2 from public.data_requests), 'admin with MFA can see requests to process them');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.data_requests$$), 'anon cannot read requests');
select pg_temp.ok(pg_temp.fails($$select public.create_data_request('export')$$), 'anon cannot create requests');

select pg_temp.as_admin();
select pg_temp.ok((select count(*) = 2 from public.audit_events where action like 'data_request.%'), 'each new request is audited once (idempotent repeat is not)');
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table still has RLS enabled');
\echo 'ALL DATA-REQUEST CHECKS PASSED'
