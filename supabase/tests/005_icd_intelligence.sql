-- ICD coding sessions, postcoordination storage, and Knowledge revision RPC isolation tests.
-- Runs after 004_knowledge_library.sql.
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
-- 1. ICD releases readable by authenticated, blocked for anon.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) >= 3 from public.icd_releases), 'authenticated user sees seeded ICD releases');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.icd_releases limit 1$$), 'anon cannot read icd_releases');

-- ---------------------------------------------------------------------------
-- 2. Coding sessions & results: strict owner isolation (admins excluded).
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.icd_coding_sessions (id, release_id, title, notes)
values ('30000000-0000-0000-0000-000000000001', '2026-01', 'Case coding B', 'Anonymised vignette');

insert into public.icd_coding_results (
  session_id, release_id, entity_key, entity_uri, code, title, postcoordination, clinician_verified
) values (
  '30000000-0000-0000-0000-000000000001',
  '2026-01',
  '1456478153',
  'http://id.who.int/icd/release/11/2026-01/mms/1456478153',
  '6A20',
  'Schizophrenia',
  '{"axes":[{"axis":"course","code":"XS8H"}]}'::jsonb,
  true
);
select pg_temp.ok((select count(*) = 1 from public.icd_coding_results where clinician_verified), 'B saved verified coding result');

select pg_temp.as_user(:A);
select pg_temp.ok((select count(*) = 0 from public.icd_coding_sessions), 'A cannot read B''s coding session');
select pg_temp.ok((select count(*) = 0 from public.icd_coding_results), 'A cannot read B''s coding results');
select pg_temp.ok(pg_temp.fails($$insert into public.icd_coding_results (session_id, release_id, entity_key, entity_uri, title) values ('30000000-0000-0000-0000-000000000001', '2026-01', '1456478153', 'http://id.who.int/icd/release/11/2026-01/mms/1456478153', 'Injected')$$),
  'A cannot insert a coding result into B''s session');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.icd_coding_sessions), 'platform admin cannot read B''s coding sessions');

-- ---------------------------------------------------------------------------
-- 3. Knowledge topic reopening increments version and allows ICD linking.
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
select id as pub_topic_id from public.topics where slug = 'first-episode-psychosis' limit 1 \gset

select pg_temp.as_user(:B);
select pg_temp.ok(pg_temp.fails(format($$select public.editor_reopen_topic('%s', 'Attempt')$$, :'pub_topic_id')),
  'resident cannot reopen a published topic');

select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok(public.editor_reopen_topic(:'pub_topic_id'::uuid, 'Add ICD-11 links') = 2,
  'faculty editor (aal2) can reopen published topic as draft v2');
select public.editor_set_topic_icd(:'pub_topic_id'::uuid, '[{"key":"1456478153","code":"6A20","title":"Schizophrenia"}]'::jsonb);
select pg_temp.ok((select jsonb_array_length(linked_icd_entities) = 1 from public.topics where id = :'pub_topic_id'::uuid),
  'editor attached structured ICD-11 links to reopened draft');
select public.editor_submit_topic(:'pub_topic_id'::uuid, 'Resubmitted v2');
select public.editor_review_topic(:'pub_topic_id'::uuid, 'published', 'Published v2');

select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
\echo 'ALL ICD INTELLIGENCE CHECKS PASSED'
