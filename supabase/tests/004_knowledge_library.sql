-- Knowledge library & editorial governance RLS isolation tests.
-- Runs after 003 (A now holds faculty_editor granted by C in test 001; B is resident; C is platform_admin).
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
-- 1. Seeded taxonomy is readable by signed-in users, never by anon.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 24 from public.content_categories), 'resident sees all 24 seeded Psychiatry categories');
select pg_temp.ok(pg_temp.fails($$insert into public.content_categories (specialty_id, slug, name) select id, 'bad', 'Bad' from public.specialties limit 1$$),
  'resident cannot add categories');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.content_categories limit 1$$), 'anon cannot read categories');
select pg_temp.ok(pg_temp.fails($$select 1 from public.topics limit 1$$), 'anon cannot read topics');

-- ---------------------------------------------------------------------------
-- 2. Faculty editor without MFA (aal1) cannot create or view drafts.
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
select id as cat_id from public.content_categories where slug = 'psychotic-disorders' limit 1 \gset

select pg_temp.as_user(:A, 'aal1');
select pg_temp.ok(pg_temp.fails(format($$select public.editor_create_topic('%s', 'first-episode-psychosis', 'First-episode psychosis', 'Initial assessment and differential considerations.')$$, :'cat_id')),
  'faculty_editor without MFA (aal1) cannot create draft topic');

-- ---------------------------------------------------------------------------
-- 3. Faculty editor WITH MFA (aal2) authors draft, adds clinical section & ref, submits, publishes.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:A, 'aal2');
select public.editor_create_topic(:'cat_id'::uuid, 'first-episode-psychosis', 'First-episode psychosis', 'Initial assessment, red flags and diagnostic considerations.') as topic_id \gset

select pg_temp.ok(pg_temp.fails(format($$select public.editor_submit_topic('%s', null)$$, :'topic_id')),
  'cannot submit draft without clinical sections and references');

-- Resident B cannot see draft topic or its sections/reviews.
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 0 from public.topics), 'resident cannot read unpublished draft topic');
select pg_temp.ok((select count(*) = 0 from public.content_reviews), 'resident cannot read editorial review logs');

-- Editor A adds a clinical section and reference, then submits and publishes.
select pg_temp.as_user(:A, 'aal2');
insert into public.topic_sections (topic_id, mode, section_key, title, body_markdown, sort_order)
values (:'topic_id'::uuid, 'clinical', 'overview', 'Clinical overview', 'Structured assessment overview for clinician review.', 1);

insert into public.clinical_references (id, title, publisher, source_type, publication_year, licence)
values ('20000000-0000-0000-0000-000000000001', 'WHO ICD-11 MMS', 'World Health Organization', 'official_classification', 2026, 'CC BY-ND 3.0 IGO');

insert into public.topic_references (topic_id, reference_id, citation_note, section_key)
values (:'topic_id'::uuid, '20000000-0000-0000-0000-000000000001', 'Classification baseline', 'overview');

-- Direct status change on topics table is impossible (no update grant).
select pg_temp.ok(pg_temp.fails(format($$update public.topics set status = 'published' where id = '%s'$$, :'topic_id')),
  'direct UPDATE on topics table is blocked');

select public.editor_submit_topic(:'topic_id'::uuid, 'Ready for review');

-- Resident B still cannot read submitted topic before publication.
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 0 from public.topics), 'resident cannot read submitted topic before publication');
select pg_temp.ok(pg_temp.fails(format($$select public.editor_review_topic('%s', 'published', null)$$, :'topic_id')),
  'resident cannot publish topic');

-- Editor A (with content.approve in aal2) publishes topic.
select pg_temp.as_user(:A, 'aal2');
select public.editor_review_topic(:'topic_id'::uuid, 'published', 'Reviewed and approved');

-- Published topic is immutable to section edits without creating a new draft.
select pg_temp.ok(pg_temp.fails(format($$insert into public.topic_sections (topic_id, mode, section_key, title, body_markdown) values ('%s', 'clinical', 'extra', 'Extra', 'Bypass review')$$, :'topic_id')),
  'cannot add sections directly to a published topic');

-- Resident B can now read the published topic, sections, and references (and search via tsvector).
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 1 from public.topics where status = 'published'), 'resident can read published topic');
select pg_temp.ok((select count(*) = 1 from public.topic_sections), 'resident can read sections of published topic');
select pg_temp.ok((select count(*) = 1 from public.topic_references), 'resident can read references of published topic');
select pg_temp.ok((select count(*) = 1 from public.topics where search_vector @@ websearch_to_tsquery('english', 'psychosis')),
  'full-text search matches published topic');

select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
\echo 'ALL KNOWLEDGE LIBRARY CHECKS PASSED'
