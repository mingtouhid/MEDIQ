-- Phase 5 Evaluation Runs RLS isolation and global schema security invariants.
-- Runs after 007_toolkit_pharma_learning.sql.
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
-- 1. eval_runs: strict MFA (aal2) + ai.manage/content.approve gating
-- ---------------------------------------------------------------------------
select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.eval_runs limit 1$$), 'anon cannot read eval_runs');
select pg_temp.ok(pg_temp.fails($$insert into public.eval_runs (suite_name, scenario_count, pass_count) values ('test', 1, 1)$$),
  'anon cannot insert eval_runs');

select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 0 from public.eval_runs), 'resident reads 0 eval_runs');
select pg_temp.ok(pg_temp.fails($$insert into public.eval_runs (suite_name, scenario_count, pass_count) values ('resident_hack', 10, 10)$$),
  'resident cannot insert eval_runs');

-- Admin :C without MFA (aal1) must also be rejected!
select pg_temp.as_user(:C, 'aal1');
select pg_temp.ok((select count(*) = 0 from public.eval_runs), 'platform admin in aal1 cannot read eval_runs');
select pg_temp.ok(pg_temp.fails($$insert into public.eval_runs (suite_name, scenario_count, pass_count) values ('aal1_bypass', 10, 10)$$),
  'platform admin in aal1 cannot insert eval_runs without MFA');

-- Admin :C with MFA (aal2) CAN insert and inspect eval_runs, and trigger writes immutable audit trail.
select pg_temp.as_user(:C, 'aal2');
insert into public.eval_runs (id, triggered_by, suite_name, environment, scenario_count, pass_count, critical_failures, duration_ms, notes)
values (
  '70000000-0000-0000-0000-000000000001',
  :C,
  'mediq-m5-core-safety',
  'local',
  40,
  40,
  0,
  42,
  'Phase 5 deterministic + security benchmark'
);

select pg_temp.ok((select count(*) = 1 from public.eval_runs where id = '70000000-0000-0000-0000-000000000001'),
  'platform admin (aal2) records and reads eval_runs');

select pg_temp.ok(
  pg_temp.fails($$insert into public.eval_runs (triggered_by, suite_name, scenario_count, pass_count) values ('00000000-0000-0000-0000-00000000000b', 'spoof', 1, 1)$$),
  'cannot spoof triggered_by as another user');

-- Append-only ledger: UPDATE and DELETE must affect 0 rows under RLS
update public.eval_runs set pass_count = 0 where id = '70000000-0000-0000-0000-000000000001';
delete from public.eval_runs where id = '70000000-0000-0000-0000-000000000001';

select pg_temp.ok(
  (select pass_count = 40 from public.eval_runs where id = '70000000-0000-0000-0000-000000000001'),
  'eval_runs ledger is append-only (update/delete blocked)');

select pg_temp.ok(
  (select count(*) >= 1 from public.audit_events where action = 'eval.run_recorded' and resource_id = '70000000-0000-0000-0000-000000000001'),
  'eval_runs insert writes immutable audit_events entry');

-- ---------------------------------------------------------------------------
-- 2. Systemic security invariants across ALL public & private objects
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
select pg_temp.ok(
  not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'every public table enforces Row Level Security'
);

select pg_temp.ok(
  not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  ),
  'zero SECURITY DEFINER functions exist in public schema'
);

select pg_temp.ok(
  not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosecdef
      and not coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%'
  ),
  'all SECURITY DEFINER functions pin search_path explicitly'
);

\echo 'ALL PHASE 5 EVALUATION & SECURITY HARDENING CHECKS PASSED'
