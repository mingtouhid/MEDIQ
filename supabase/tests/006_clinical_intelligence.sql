-- Phase 3 Clinical Intelligence, Pathways, RAG & AI Governance isolation tests.
-- Runs after 005_icd_intelligence.sql.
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
-- 1. Clinical cases & child tables: strict owner isolation (admins excluded).
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
insert into public.clinical_cases (id, title, care_setting, age_band, narrative, anonymisation_confirmed)
values (
  '40000000-0000-0000-0000-000000000001',
  'Anonymised acute psychosis & fever case',
  'emergency',
  'young_adult',
  'Patient with acute confusion, lead-pipe rigidity and hyperthermia after recent haloperidol.',
  true
);

insert into public.case_findings (case_id, domain, label, state, provenance)
values
  ('40000000-0000-0000-0000-000000000001', 'physical_vitals', 'Lead-pipe rigidity', 'present', 'clinician_entered'),
  ('40000000-0000-0000-0000-000000000001', 'investigations', 'Serum creatine kinase', 'not_assessed', 'clinician_entered');

insert into public.case_differentials (case_id, category, diagnosis_name, urgency)
values ('40000000-0000-0000-0000-000000000001', 'dangerous', 'Neuroleptic malignant syndrome', 'emergency');

insert into public.case_investigations (case_id, name, category, urgency)
values ('40000000-0000-0000-0000-000000000001', 'Stat serum CK', 'laboratory', 'stat');

insert into public.case_management_plans (case_id, category, title, consideration_text)
values ('40000000-0000-0000-0000-000000000001', 'safety', 'Hold dopamine antagonists', 'Consider stopping all antipsychotics pending urgent evaluation.');

-- Clinical document draft safety: cannot insert already clinician_accepted
select pg_temp.ok(pg_temp.fails($$
  insert into public.clinical_documents (case_id, doc_type, title, content_markdown, status, accepted_at, accepted_by)
  values ('40000000-0000-0000-0000-000000000001', 'progress_note', 'Pre-signed', 'Cannot start accepted', 'clinician_accepted', now(), auth.uid())
$$), 'new clinical document cannot bypass draft state on insert');

insert into public.clinical_documents (id, case_id, doc_type, title, content_markdown)
values ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'admission_assessment', 'Draft Admission Note', 'Structured psychiatric note draft.');

select pg_temp.ok(pg_temp.fails($$
  update public.clinical_documents set status = 'clinician_accepted' where id = '41000000-0000-0000-0000-000000000001'
$$), 'cannot accept clinical document without accepted_at and accepted_by');

update public.clinical_documents
set status = 'clinician_accepted', accepted_at = now(), accepted_by = auth.uid()
where id = '41000000-0000-0000-0000-000000000001';
select pg_temp.ok((select status = 'clinician_accepted' from public.clinical_documents where id = '41000000-0000-0000-0000-000000000001'),
  'clinician can explicitly accept own document draft');

-- Cross-user isolation: A and Platform Admin C (even aal2) cannot read or inject into B's clinical case
select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.clinical_cases), 'faculty editor A cannot read B''s clinical cases');
select pg_temp.ok((select count(*) = 0 from public.case_findings), 'faculty editor A cannot read B''s findings');
select pg_temp.ok(pg_temp.fails($$
  insert into public.case_findings (case_id, domain, label, state)
  values ('40000000-0000-0000-0000-000000000001', 'mse', 'Injected', 'present')
$$), 'A cannot inject case finding into B''s case');
select pg_temp.ok(pg_temp.fails($$
  insert into public.icd_coding_sessions (case_id, release_id, title)
  values ('40000000-0000-0000-0000-000000000001', '2026-01', 'Cross-tenant case link')
$$), 'A cannot attach coding session to B''s case_id');

select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) = 0 from public.clinical_cases), 'platform admin C cannot read B''s clinical cases');
select pg_temp.ok((select count(*) = 0 from public.clinical_documents), 'platform admin C cannot read B''s clinical documents');

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$select 1 from public.clinical_cases limit 1$$), 'anon cannot read clinical_cases');

-- ---------------------------------------------------------------------------
-- 2. Clinical pathways & RAG knowledge_chunks: only published visible to clinicians.
-- ---------------------------------------------------------------------------
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 0 from public.clinical_pathways), 'resident sees zero unpublished pathways');
select pg_temp.ok(pg_temp.fails($$
  insert into public.knowledge_chunks (source_kind, source_title, approval_status, chunk_text)
  values ('topic_section', 'Injected unapproved chunk', 'published', 'Hallucinated medical advice')
$$), 'resident cannot inject knowledge_chunks');

-- Faculty editor WITHOUT aal2 cannot view submitted pathways
select pg_temp.as_user(:A, 'aal1');
select pg_temp.ok((select count(*) = 0 from public.clinical_pathways), 'faculty editor in aal1 cannot see submitted pathways');

-- Faculty editor WITH aal2 sees all 12 submitted pathways, publishes one, and RAG auto-syncs!
select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok((select count(*) = 12 from public.clinical_pathways where status = 'submitted'),
  '12 seeded Psychiatry pathways visible to faculty editor (aal2)');

select id as nms_id from public.clinical_pathways where slug = 'neuroleptic-malignant-syndrome' limit 1 \gset
select public.editor_review_pathway(:'nms_id'::uuid, 'published', 'Specialist peer-reviewed');

-- Also re-sync a published topic so topic chunks appear in match_knowledge_chunks
select id as fep_topic_id from public.topics where slug = 'first-episode-psychosis' limit 1 \gset
select public.editor_reopen_topic(:'fep_topic_id'::uuid, 'Reopen for RAG verification');
select public.editor_submit_topic(:'fep_topic_id'::uuid, 'Resubmit v3');
select public.editor_review_topic(:'fep_topic_id'::uuid, 'published', 'Publish v3 for RAG');

-- Resident now sees published pathway and published RAG chunks ONLY
select pg_temp.as_user(:B);
select pg_temp.ok((select count(*) = 1 from public.clinical_pathways where slug = 'neuroleptic-malignant-syndrome'),
  'resident sees published NMS pathway');
select pg_temp.ok((select count(*) >= 2 from public.knowledge_chunks where approval_status = 'published'),
  'published topic & pathway auto-synced to knowledge_chunks');
select pg_temp.ok((select count(*) >= 1 from public.match_knowledge_chunks('rigidity hyperthermia', 'psychiatry', 5)),
  'match_knowledge_chunks returns matching published NMS pathway');

-- ---------------------------------------------------------------------------
-- 3. AI governance: model_registry, ai_runs, safety_events
-- ---------------------------------------------------------------------------
select pg_temp.ok((select count(*) >= 4 from public.model_registry where is_enabled),
  'resident reads enabled models in model_registry');
update public.model_registry set allow_fallback_in_high_risk = true where id = 'openai:gpt-4o';
select pg_temp.ok(pg_temp.fails($$select public.admin_set_default_clinical_model('openai:gpt-4o')$$),
  'resident cannot change default clinical model via RPC');

insert into public.ai_runs (id, case_id, workflow, intent, risk_level, model_registry_id, redactions_applied, status)
values ('42000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'case_analyse', 'differential_triage', 'high', 'anthropic:claude-sonnet-4-5', 1, 'deterministic_only');

insert into public.safety_events (run_id, event_type, severity, redacted_detail)
values ('42000000-0000-0000-0000-000000000001', 'pii_redacted', 'info', 'Stripped 1 identifier pattern before dispatch');

-- Verify resident's UPDATE attempt did not change model_registry
select pg_temp.as_admin();
select pg_temp.ok((select not allow_fallback_in_high_risk from public.model_registry where id = 'openai:gpt-4o'),
  'model_registry unchanged by resident update attempt');

-- Admin C (aal2) can monitor non-PHI ai_runs & safety_events, NOT clinical ai_sessions/ai_messages
select pg_temp.as_user(:C, 'aal2');
select pg_temp.ok((select count(*) >= 1 from public.ai_runs), 'platform admin (aal2) can inspect operational ai_runs telemetry');
select pg_temp.ok((select count(*) >= 1 from public.safety_events), 'platform admin (aal2) can inspect redacted safety_events queue');
select pg_temp.ok((select count(*) = 0 from public.ai_sessions), 'platform admin cannot read clinicians'' private ai_sessions');

select pg_temp.ok(pg_temp.fails($$select public.admin_set_default_clinical_model('openai:gpt-4o-mini')$$),
  'low-risk model cannot be assigned as default clinical high-acuity model');
select public.admin_set_default_clinical_model('openai:gpt-4o');
select pg_temp.ok((select is_default_for_clinical from public.model_registry where id = 'openai:gpt-4o'),
  'platform admin (aal2) with ai.manage can set default approved_clinical model');

-- Final invariant check across all public tables
select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table has RLS enabled');
\echo 'ALL CLINICAL INTELLIGENCE CHECKS PASSED'
