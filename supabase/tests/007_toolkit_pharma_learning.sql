-- Phase 4 Psychiatry Toolkit, Pharmacology & Learning Engine isolation tests.
-- Runs after 006_clinical_intelligence.sql.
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
-- 1. Pharmacology monographs, interactions & copyright-gated clinical_tools
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
select pg_temp.ok((select count(distinct category) = 10 from public.drugs where status = 'published'),
  'all 10 Psychiatry pharmacology categories seeded and readable by signed-in user');
select pg_temp.ok((select count(*) >= 15 from public.drug_interactions),
  'curated drug interaction rules readable by signed-in user');
select pg_temp.ok((select count(*) >= 14 from public.clinical_tools),
  'all psychiatry instruments and calculator entry registered');
select pg_temp.ok(
  (select count(*) = 3 from public.clinical_tools where slug in ('panss','moca','mmse') and licence_status = 'restricted_permission_required'),
  'restricted instruments PANSS, MoCA and MMSE gated with explicit licence status');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.drugs limit 1$$), 'anon cannot read drugs');
select pg_temp.ok(pg_temp.fails($$select 1 from public.clinical_tools limit 1$$), 'anon cannot read clinical_tools');

-- ---------------------------------------------------------------------------
-- 2. Scale sessions: owner-only + cross-tenant case_id injection blocked
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.scale_sessions (id, case_id, tool_slug, title, raw_score, max_score, severity_band, interpretation)
values (
  '50000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001',
  'ciwa-ar',
  'Day 1 alcohol withdrawal screen',
  14,
  67,
  'Moderate withdrawal',
  'Deterministic CIWA-Ar score 14/67.'
);
select pg_temp.ok((select count(*) = 1 from public.scale_sessions), 'B reads own scale session');

select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.scale_sessions), 'faculty editor A cannot read B''s scale_sessions');
select pg_temp.ok(pg_temp.fails($$
  insert into public.scale_sessions (case_id, tool_slug, title, interpretation)
  values ('40000000-0000-0000-0000-000000000001', 'ciwa-ar', 'Cross-tenant scale', 'Should fail')
$$), 'A cannot link scale session to B''s clinical case');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.scale_sessions), 'platform admin C cannot read B''s scale sessions');

-- ---------------------------------------------------------------------------
-- 3. Learning engine: hidden MCQ answer column, RPC grading + wrong->SRS
-- ---------------------------------------------------------------------------
select pg_temp.as_admin();
select q.id as mcq_id from public.questions q where q.question_type = 'vignette' limit 1 \gset
select id as wrong_opt_id from public.question_options where question_id = :'mcq_id'::uuid and is_correct = false limit 1 \gset
select id as right_opt_id from public.question_options where question_id = :'mcq_id'::uuid and is_correct = true limit 1 \gset

select pg_temp.as_user(:B);
-- Resident cannot select is_correct directly from question_options!
select pg_temp.ok(pg_temp.fails($$select is_correct from public.question_options limit 1$$),
  'authenticated learner cannot read question_options.is_correct directly');
-- Resident cannot read explanation BEFORE attempting the question!
select pg_temp.ok((select count(*) = 0 from public.question_explanations where question_id = :'mcq_id'::uuid),
  'explanation hidden until learner attempts question');

-- Submit wrong answer via server RPC -> grades false, logs attempt, adds to revision_items, unlocks explanation!
select pg_temp.ok(
  ((public.submit_mcq_attempt(:'mcq_id'::uuid, :'wrong_opt_id'::uuid, 45, 'practice', true) ->> 'is_correct')::boolean = false),
  'submit_mcq_attempt grades incorrect option accurately'
);
select pg_temp.ok((select count(*) = 1 from public.user_attempts where question_id = :'mcq_id'::uuid),
  'user_attempts records learner submission');
select pg_temp.ok((select count(*) = 1 from public.revision_items where question_id = :'mcq_id'::uuid and source_kind = 'incorrect_mcq'),
  'missed MCQ automatically added to spaced repetition / incorrect-question notebook');
select pg_temp.ok((select count(*) = 1 from public.question_explanations where question_id = :'mcq_id'::uuid),
  'explanation unlocked after learner submits attempt');

-- Submit correct answer
select pg_temp.ok(
  ((public.submit_mcq_attempt(:'mcq_id'::uuid, :'right_opt_id'::uuid, 20, 'practice', true) ->> 'is_correct')::boolean = true),
  'submit_mcq_attempt grades correct option accurately'
);

-- Viva session + turns owner isolation
insert into public.viva_sessions (id, mode, category_slug, title, scenario_prompt)
values ('51000000-0000-0000-0000-000000000001', 'viva', 'mood-disorders', 'Lithium Viva B', 'Counselling viva scenario');
insert into public.viva_turns (session_id, turn_index, speaker, content)
values ('51000000-0000-0000-0000-000000000001', 1, 'examiner', 'What labs do you check before lithium?');

select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.user_attempts), 'A cannot read B''s MCQ attempts');
select pg_temp.ok((select count(*) = 0 from public.revision_items), 'A cannot read B''s spaced repetition cards');
select pg_temp.ok((select count(*) = 0 from public.viva_sessions), 'A cannot read B''s viva sessions');
select pg_temp.ok(pg_temp.fails($$
  insert into public.viva_turns (session_id, turn_index, speaker, content)
  values ('51000000-0000-0000-0000-000000000001', 2, 'candidate', 'Injected turn')
$$), 'A cannot insert viva turn into B''s session');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.viva_sessions), 'platform admin C cannot read B''s viva sessions');
select pg_temp.ok((select count(*) = 0 from public.learning_goals), 'platform admin C cannot read learners'' goals');

-- Verify workflow 'viva_examine' is permitted in ai_runs & prompt_versions
select pg_temp.as_user(:B);
insert into public.ai_runs (workflow, intent, risk_level, status)
values ('viva_examine', 'viva_feedback', 'low', 'deterministic_only');
select pg_temp.ok((select count(*) = 1 from public.ai_runs where workflow = 'viva_examine'),
  'viva_examine workflow permitted on ai_runs');

select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
\echo 'ALL PHASE 4 TOOLKIT, PHARMA & LEARNING CHECKS PASSED'
