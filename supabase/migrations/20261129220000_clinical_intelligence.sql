-- =============================================================================
-- M3 Clinical Intelligence, Pathways, RAG & AI Governance
-- (Blueprint Parts 5–7, Domains D & G).
--
-- Rules enforced at database level:
--   * Clinical case data (cases, findings, differentials, investigations, plans,
--     documents, AI sessions/messages/feedback) is strict owner-only (admins excluded).
--   * Clinical pathways follow Knowledge editorial separation of duties
--     (content.edit vs content.approve, MFA aal2 required).
--   * knowledge_chunks exposes ONLY approval_status = 'published' rows to clinicians,
--     and auto-syncs strictly on editorial publish (never unapproved AI/drafts).
--   * pgvector (vector(1536) + HNSW) activates automatically when extension `vector`
--     is available (e.g. Supabase Cloud), while preserving full Postgres FTS parity
--     on vanilla Postgres 17 CI runners.
--   * AI model registry stores provider metadata & env var names ONLY (zero secrets).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Permissions & conditional pgvector extension
-- ---------------------------------------------------------------------------
insert into public.permissions (key, description) values
  ('ai.manage', 'Manage AI model registry, prompt versions and safety event queue')
on conflict (key) do nothing;

insert into public.role_permissions (role_key, permission_key) values
  ('platform_admin', 'ai.manage')
on conflict do nothing;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'vector') then
    execute 'create extension if not exists vector with schema extensions';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Domain D: Clinical Cases (strict owner-only; admins excluded)
-- ---------------------------------------------------------------------------
create table public.clinical_cases (
  id                      uuid primary key default gen_random_uuid(),
  owner_id                uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  specialty_slug          text not null default 'psychiatry' references public.specialties(slug) on delete restrict,
  title                   text not null check (char_length(title) between 2 and 200),
  care_setting            text not null default 'outpatient' check (care_setting in ('outpatient', 'inpatient', 'emergency', 'consultation_liaison', 'telepsychiatry')),
  age_band                text not null default 'adult' check (age_band in ('child_adolescent', 'young_adult', 'adult', 'older_adult', 'unspecified')),
  sex_at_birth            text not null default 'unspecified' check (sex_at_birth in ('female', 'male', 'intersex', 'unspecified')),
  chief_complaint         text not null default '' check (char_length(chief_complaint) <= 500),
  narrative               text not null default '' check (char_length(narrative) <= 30000),
  structured_intake       jsonb not null default '{}'::jsonb,
  anonymisation_confirmed boolean not null default false,
  redaction_count         integer not null default 0 check (redaction_count >= 0),
  problem_representation  text check (char_length(problem_representation) <= 4000),
  formulation_summary     jsonb not null default '{}'::jsonb,
  follow_up_questions     jsonb not null default '[]'::jsonb,
  icd_suggestions         jsonb not null default '[]'::jsonb,
  status                  text not null default 'intake' check (status in ('intake', 'analysed', 'archived')),
  last_analysed_at        timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index clinical_cases_owner_idx on public.clinical_cases(owner_id, updated_at desc);
create index clinical_cases_specialty_idx on public.clinical_cases(specialty_slug);

create trigger clinical_cases_touch before update on public.clinical_cases
  for each row execute function private.touch_updated_at();

-- Link icd_coding_sessions.case_id -> clinical_cases and enforce owner validation
alter table public.icd_coding_sessions
  add constraint icd_coding_sessions_case_fk
  foreign key (case_id) references public.clinical_cases(id) on delete set null;
create index if not exists icd_coding_sessions_case_idx
  on public.icd_coding_sessions(case_id) where case_id is not null;

drop policy if exists icd_coding_sessions_owner_all on public.icd_coding_sessions;
create policy icd_coding_sessions_owner_select on public.icd_coding_sessions
  for select to authenticated using (owner_id = (select auth.uid()));
create policy icd_coding_sessions_owner_insert on public.icd_coding_sessions
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      case_id is null
      or exists (
        select 1 from public.clinical_cases c
        where c.id = icd_coding_sessions.case_id and c.owner_id = (select auth.uid())
      )
    )
  );
create policy icd_coding_sessions_owner_update on public.icd_coding_sessions
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (
      case_id is null
      or exists (
        select 1 from public.clinical_cases c
        where c.id = icd_coding_sessions.case_id and c.owner_id = (select auth.uid())
      )
    )
  );
create policy icd_coding_sessions_owner_delete on public.icd_coding_sessions
  for delete to authenticated using (owner_id = (select auth.uid()));

create table public.case_findings (
  id                   uuid primary key default gen_random_uuid(),
  case_id              uuid not null references public.clinical_cases(id) on delete cascade,
  owner_id             uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  domain               text not null check (domain in ('history', 'mse', 'physical_vitals', 'investigations', 'medication', 'substance', 'risk', 'functional', 'other')),
  label                text not null check (char_length(label) between 1 and 200),
  state                text not null check (state in ('present', 'absent', 'unknown', 'not_assessed', 'contradictory')),
  provenance           text not null default 'clinician_entered' check (provenance in ('clinician_entered', 'narrative_extracted', 'retrieved_source', 'ai_interpretation', 'clinician_confirmed')),
  evidence_excerpt     text check (char_length(evidence_excerpt) <= 1000),
  notes                text check (char_length(notes) <= 1000),
  clinician_confirmed  boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index case_findings_case_idx on public.case_findings(case_id, domain, created_at);
create index case_findings_owner_idx on public.case_findings(owner_id);

create trigger case_findings_touch before update on public.case_findings
  for each row execute function private.touch_updated_at();

create table public.case_differentials (
  id                          uuid primary key default gen_random_uuid(),
  case_id                     uuid not null references public.clinical_cases(id) on delete cascade,
  owner_id                    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category                    text not null check (category in ('likely', 'plausible', 'dangerous')),
  diagnosis_name              text not null check (char_length(diagnosis_name) between 2 and 240),
  icd_code                    text check (char_length(icd_code) <= 40),
  icd_entity_key              text check (char_length(icd_entity_key) <= 40),
  urgency                     text not null default 'routine' check (urgency in ('emergency', 'urgent', 'routine')),
  supporting_findings         jsonb not null default '[]'::jsonb,
  contradictory_findings      jsonb not null default '[]'::jsonb,
  missing_information         jsonb not null default '[]'::jsonb,
  distinguishing_features     text[] not null default '{}',
  recommended_investigations  text[] not null default '{}',
  classification_requirements text check (char_length(classification_requirements) <= 2000),
  references_meta             jsonb not null default '[]'::jsonb,
  provenance                  text not null default 'ai_interpretation' check (provenance in ('clinician_entered', 'retrieved_source', 'ai_interpretation', 'clinician_confirmed')),
  clinician_status            text not null default 'unreviewed' check (clinician_status in ('unreviewed', 'considering', 'prioritised', 'deprioritised', 'ruled_out')),
  sort_order                  integer not null default 0,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
create index case_differentials_case_idx on public.case_differentials(case_id, category, sort_order);
create index case_differentials_owner_idx on public.case_differentials(owner_id);

create trigger case_differentials_touch before update on public.case_differentials
  for each row execute function private.touch_updated_at();

create table public.case_investigations (
  id             uuid primary key default gen_random_uuid(),
  case_id        uuid not null references public.clinical_cases(id) on delete cascade,
  owner_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name           text not null check (char_length(name) between 2 and 200),
  category       text not null check (category in ('laboratory', 'toxicology', 'neuroimaging', 'ecg', 'rating_scale', 'physical_medical', 'specialist_consult')),
  rationale      text not null default '' check (char_length(rationale) <= 1500),
  urgency        text not null default 'routine' check (urgency in ('stat', 'urgent', 'routine')),
  result_summary text check (char_length(result_summary) <= 2000),
  status         text not null default 'suggested' check (status in ('suggested', 'planned_outside_mediq', 'completed', 'deferred', 'not_indicated')),
  provenance     text not null default 'ai_interpretation' check (provenance in ('clinician_entered', 'retrieved_source', 'ai_interpretation', 'clinician_confirmed')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index case_investigations_case_idx on public.case_investigations(case_id, urgency, created_at);
create index case_investigations_owner_idx on public.case_investigations(owner_id);

create trigger case_investigations_touch before update on public.case_investigations
  for each row execute function private.touch_updated_at();

create table public.case_management_plans (
  id                  uuid primary key default gen_random_uuid(),
  case_id             uuid not null references public.clinical_cases(id) on delete cascade,
  owner_id            uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category            text not null check (category in ('safety', 'acute_stabilisation', 'biopsychosocial_consideration', 'monitoring', 'disposition', 'follow_up', 'education')),
  title               text not null check (char_length(title) between 2 and 240),
  consideration_text  text not null check (char_length(consideration_text) between 2 and 4000),
  precautions         text check (char_length(precautions) <= 2000),
  monitoring_items    text[] not null default '{}',
  references_meta     jsonb not null default '[]'::jsonb,
  provenance          text not null default 'ai_interpretation' check (provenance in ('clinician_entered', 'retrieved_source', 'ai_interpretation', 'clinician_confirmed')),
  clinician_decision  text not null default 'pending' check (clinician_decision in ('pending', 'accepted_for_plan', 'deferred', 'not_applicable')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index case_management_plans_case_idx on public.case_management_plans(case_id, category, created_at);
create index case_management_plans_owner_idx on public.case_management_plans(owner_id);

create trigger case_management_plans_touch before update on public.case_management_plans
  for each row execute function private.touch_updated_at();

create table public.clinical_documents (
  id               uuid primary key default gen_random_uuid(),
  case_id          uuid not null references public.clinical_cases(id) on delete cascade,
  owner_id         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  doc_type         text not null check (doc_type in (
    'psychiatric_history', 'mse', 'diagnostic_formulation', 'progress_note',
    'admission_assessment', 'risk_assessment', 'treatment_plan',
    'discharge_summary', 'referral_note', 'clinical_handover'
  )),
  title            text not null check (char_length(title) between 2 and 200),
  content_markdown text not null check (char_length(content_markdown) between 5 and 40000),
  status           text not null default 'draft' check (status in ('draft', 'clinician_accepted', 'archived')),
  version          integer not null default 1 check (version >= 1),
  provenance       text not null default 'ai_interpretation' check (provenance in ('clinician_entered', 'ai_interpretation', 'clinician_confirmed')),
  accepted_at      timestamptz,
  accepted_by      uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index clinical_documents_case_idx on public.clinical_documents(case_id, created_at desc);
create index clinical_documents_owner_idx on public.clinical_documents(owner_id);
create index clinical_documents_accepted_by_idx on public.clinical_documents(accepted_by) where accepted_by is not null;

create trigger clinical_documents_touch before update on public.clinical_documents
  for each row execute function private.touch_updated_at();

-- Safety invariant: newly inserted clinical documents must always start as 'draft'
-- and 'clinician_accepted' requires explicit accepted_by = auth.uid() & accepted_at.
create or replace function private.enforce_document_draft_safety()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status <> 'draft' then
    raise exception 'new clinical documents must begin in draft status' using errcode = '22023';
  end if;
  if new.status = 'clinician_accepted' then
    if new.accepted_at is null or new.accepted_by is null or new.accepted_by <> (select auth.uid()) then
      raise exception 'clinician_accepted status requires explicit clinician review' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger clinical_documents_draft_safety
  before insert or update on public.clinical_documents
  for each row execute function private.enforce_document_draft_safety();

-- ---------------------------------------------------------------------------
-- 2. Psychiatry Clinical Pathways (Blueprint §24 — Editorial governance)
-- ---------------------------------------------------------------------------
create table public.clinical_pathways (
  id                     uuid primary key default gen_random_uuid(),
  specialty_id           uuid not null references public.specialties(id) on delete restrict,
  slug                   text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title                  text not null check (char_length(title) between 2 and 160),
  summary                text not null check (char_length(summary) between 10 and 800),
  severity_tier          text not null default 'emergency' check (severity_tier in ('emergency', 'urgent', 'specialist')),
  status                 text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  current_version        integer not null default 1 check (current_version >= 1),
  review_interval_months smallint not null default 6 check (review_interval_months in (6, 12)),
  entry_criteria         text[] not null default '{}',
  initial_assessment     text[] not null default '{}',
  red_flags              jsonb not null default '[]'::jsonb,
  decision_branches      jsonb not null default '[]'::jsonb,
  investigations         jsonb not null default '[]'::jsonb,
  management_options     jsonb not null default '[]'::jsonb,
  monitoring             text[] not null default '{}',
  escalation_criteria    text[] not null default '{}',
  linked_icd_entities    jsonb not null default '[]'::jsonb,
  references_meta        jsonb not null default '[]'::jsonb,
  author_id              uuid references public.profiles(id) on delete set null,
  reviewer_id            uuid references public.profiles(id) on delete set null,
  approved_at            timestamptz,
  published_at           timestamptz,
  next_review_at         timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  search_vector          tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, ''))
  ) stored
);
create index clinical_pathways_specialty_idx on public.clinical_pathways(specialty_id);
create index clinical_pathways_status_idx on public.clinical_pathways(status, updated_at desc);
create index clinical_pathways_author_idx on public.clinical_pathways(author_id) where author_id is not null;
create index clinical_pathways_reviewer_idx on public.clinical_pathways(reviewer_id) where reviewer_id is not null;
create index clinical_pathways_search_idx on public.clinical_pathways using gin (search_vector);

create trigger clinical_pathways_touch before update on public.clinical_pathways
  for each row execute function private.touch_updated_at();

create table public.pathway_reviews (
  id          uuid primary key default gen_random_uuid(),
  pathway_id  uuid not null references public.clinical_pathways(id) on delete cascade,
  version     integer not null,
  from_status text not null,
  to_status   text not null,
  actor_id    uuid references public.profiles(id) on delete set null,
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index pathway_reviews_pathway_idx on public.pathway_reviews(pathway_id, created_at desc);
create index pathway_reviews_actor_idx on public.pathway_reviews(actor_id) where actor_id is not null;

-- ---------------------------------------------------------------------------
-- 3. RAG Corpus: public.knowledge_chunks (Curated published sources ONLY)
-- ---------------------------------------------------------------------------
create table public.knowledge_chunks (
  id                   uuid primary key default gen_random_uuid(),
  source_kind          text not null check (source_kind in ('topic_section', 'pathway', 'reference_excerpt')),
  topic_id             uuid references public.topics(id) on delete cascade,
  pathway_id           uuid references public.clinical_pathways(id) on delete cascade,
  reference_id         uuid references public.clinical_references(id) on delete set null,
  specialty_slug       text not null default 'psychiatry' references public.specialties(slug) on delete restrict,
  mode                 text not null default 'clinical' check (mode in ('clinical', 'academic', 'pathway')),
  section_key          text check (char_length(section_key) <= 100),
  source_title         text not null check (char_length(source_title) between 2 and 300),
  publisher            text not null default 'MEDIQ Psychiatry Editorial' check (char_length(publisher) between 2 and 200),
  source_type          text not null default 'guideline' check (source_type in ('guideline', 'review', 'textbook', 'primary_study', 'official_classification', 'monograph', 'pathway')),
  publication_year     smallint check (publication_year between 1900 and 2100),
  review_date          timestamptz,
  version_num          integer not null default 1 check (version_num >= 1),
  evidence_category    text not null default 'specialist_reviewed',
  population_geography text not null default 'Global / India psychiatry',
  licence              text not null default 'Verify publisher terms',
  approval_status      text not null default 'draft' check (approval_status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  chunk_index          integer not null default 0 check (chunk_index >= 0),
  chunk_text           text not null check (char_length(chunk_text) between 10 and 12000),
  section_meta         jsonb not null default '{}'::jsonb,
  embedding_model      text check (char_length(embedding_model) <= 120),
  search_vector        tsvector generated always as (
    to_tsvector('english', coalesce(source_title, '') || ' ' || coalesce(chunk_text, ''))
  ) stored,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index knowledge_chunks_topic_idx on public.knowledge_chunks(topic_id) where topic_id is not null;
create index knowledge_chunks_pathway_idx on public.knowledge_chunks(pathway_id) where pathway_id is not null;
create index knowledge_chunks_reference_idx on public.knowledge_chunks(reference_id) where reference_id is not null;
create index knowledge_chunks_specialty_idx on public.knowledge_chunks(specialty_slug, approval_status);
create index knowledge_chunks_search_idx on public.knowledge_chunks using gin (search_vector);

create trigger knowledge_chunks_touch before update on public.knowledge_chunks
  for each row execute function private.touch_updated_at();

do $$
begin
  if exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'vector' and n.nspname = 'extensions'
  ) then
    execute 'alter table public.knowledge_chunks add column if not exists embedding extensions.vector(1536)';
    execute 'create index if not exists knowledge_chunks_embedding_idx on public.knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops)';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Domain G: AI Gateway Governance (Registry, Prompts, Runs, Safety Events)
-- ---------------------------------------------------------------------------
create table public.model_registry (
  id                          text primary key check (id ~ '^[a-z0-9:._-]+$'),
  provider                    text not null check (provider in ('openai', 'anthropic', 'google', 'openai_compatible')),
  model_id                    text not null check (char_length(model_id) between 2 and 160),
  display_name                text not null check (char_length(display_name) between 2 and 160),
  env_key_name                text not null check (env_key_name ~ '^[A-Z0-9_]+$'),
  capabilities                jsonb not null default '{}'::jsonb,
  context_limit               integer not null default 128000 check (context_limit > 0),
  input_cost_per_1m           numeric(10, 4) not null default 0 check (input_cost_per_1m >= 0),
  output_cost_per_1m          numeric(10, 4) not null default 0 check (output_cost_per_1m >= 0),
  latency_class               text not null default 'medium' check (latency_class in ('low', 'medium', 'high')),
  clinical_eval_status        text not null default 'pending_evaluation' check (clinical_eval_status in ('pending_evaluation', 'approved_low_risk', 'approved_clinical', 'deprecated')),
  permitted_workflows         text[] not null default '{}',
  fallback_model_id           text references public.model_registry(id) on delete set null,
  allow_fallback_in_high_risk boolean not null default false,
  version_tag                 text not null default '1.0',
  is_enabled                  boolean not null default true,
  is_default_for_clinical     boolean not null default false,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  check (not is_default_for_clinical or (is_enabled and clinical_eval_status = 'approved_clinical'))
);
create index model_registry_fallback_idx on public.model_registry(fallback_model_id) where fallback_model_id is not null;
create unique index model_registry_one_clinical_default_idx on public.model_registry ((1)) where is_default_for_clinical;

create or replace function private.admin_set_default_clinical_model(p_model_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ok boolean;
begin
  if not private.has_permission('ai.manage') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select (is_enabled and clinical_eval_status = 'approved_clinical')
  into v_ok
  from public.model_registry
  where id = p_model_id;

  if not found then
    raise exception 'model not found' using errcode = 'P0002';
  end if;
  if not coalesce(v_ok, false) then
    raise exception 'default clinical model must be enabled and approved_clinical' using errcode = '22023';
  end if;

  update public.model_registry set is_default_for_clinical = false where is_default_for_clinical;
  update public.model_registry set is_default_for_clinical = true where id = p_model_id;
  perform private.log_audit('ai_model.default_changed', 'model_registry', p_model_id, '{}'::jsonb);
end;
$$;

create or replace function public.admin_set_default_clinical_model(p_model_id text)
returns void language sql security invoker set search_path = '' as $$
  select private.admin_set_default_clinical_model(p_model_id);
$$;

revoke all on function private.admin_set_default_clinical_model(text),
  public.admin_set_default_clinical_model(text) from public, anon;
grant execute on function private.admin_set_default_clinical_model(text),
  public.admin_set_default_clinical_model(text) to authenticated;

create trigger model_registry_touch before update on public.model_registry
  for each row execute function private.touch_updated_at();

create table public.prompt_versions (
  id                    uuid primary key default gen_random_uuid(),
  workflow              text not null check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain')),
  version               integer not null check (version >= 1),
  system_prompt         text not null check (char_length(system_prompt) between 20 and 16000),
  output_schema_version text not null default 'v1',
  status                text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by            uuid references public.profiles(id) on delete set null,
  created_at            timestamptz not null default now(),
  unique (workflow, version)
);
create index prompt_versions_workflow_idx on public.prompt_versions(workflow, status);
create index prompt_versions_created_by_idx on public.prompt_versions(created_by) where created_by is not null;

create table public.ai_sessions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  case_id    uuid references public.clinical_cases(id) on delete cascade,
  workflow   text not null check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain')),
  title      text not null check (char_length(title) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_sessions_owner_idx on public.ai_sessions(owner_id, updated_at desc);
create index ai_sessions_case_idx on public.ai_sessions(case_id) where case_id is not null;

create trigger ai_sessions_touch before update on public.ai_sessions
  for each row execute function private.touch_updated_at();

create table public.ai_messages (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.ai_sessions(id) on delete cascade,
  owner_id           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  role               text not null check (role in ('clinician', 'gateway', 'system')),
  structured_payload jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);
create index ai_messages_session_idx on public.ai_messages(session_id, created_at);
create index ai_messages_owner_idx on public.ai_messages(owner_id);

-- ai_runs holds operational metadata ONLY (never clinical prose or PHI)
create table public.ai_runs (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  session_id         uuid references public.ai_sessions(id) on delete set null,
  case_id            uuid references public.clinical_cases(id) on delete set null,
  workflow           text not null check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain')),
  intent             text not null,
  risk_level         text not null check (risk_level in ('low', 'moderate', 'high')),
  model_registry_id  text references public.model_registry(id) on delete set null,
  prompt_version_id  uuid references public.prompt_versions(id) on delete set null,
  fallback_used      boolean not null default false,
  redactions_applied integer not null default 0 check (redactions_applied >= 0),
  retrieved_chunks   integer not null default 0 check (retrieved_chunks >= 0),
  verified_citations integer not null default 0 check (verified_citations >= 0),
  stripped_citations integer not null default 0 check (stripped_citations >= 0),
  input_tokens       integer not null default 0 check (input_tokens >= 0),
  output_tokens      integer not null default 0 check (output_tokens >= 0),
  estimated_cost_usd numeric(10, 6) not null default 0 check (estimated_cost_usd >= 0),
  latency_ms         integer not null default 0 check (latency_ms >= 0),
  status             text not null check (status in ('succeeded', 'deterministic_only', 'provider_unavailable', 'downgrade_blocked', 'validation_failed', 'error')),
  error_code         text check (char_length(error_code) <= 100),
  created_at         timestamptz not null default now()
);
create index ai_runs_owner_idx on public.ai_runs(owner_id, created_at desc);
create index ai_runs_session_idx on public.ai_runs(session_id) where session_id is not null;
create index ai_runs_case_idx on public.ai_runs(case_id) where case_id is not null;
create index ai_runs_model_idx on public.ai_runs(model_registry_id) where model_registry_id is not null;
create index ai_runs_prompt_idx on public.ai_runs(prompt_version_id) where prompt_version_id is not null;
create index ai_runs_created_idx on public.ai_runs(created_at desc);

create table public.ai_citations (
  id              uuid primary key default gen_random_uuid(),
  run_id          uuid not null references public.ai_runs(id) on delete cascade,
  owner_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  chunk_id        uuid references public.knowledge_chunks(id) on delete set null,
  reference_id    uuid references public.clinical_references(id) on delete set null,
  source_title    text not null check (char_length(source_title) between 2 and 300),
  source_type     text not null check (source_type in ('knowledge_chunk', 'pathway', 'who_icd11', 'clinical_reference', 'deterministic_rule')),
  source_uri      text check (char_length(source_uri) <= 500),
  verified        boolean not null default true,
  created_at      timestamptz not null default now()
);
create index ai_citations_run_idx on public.ai_citations(run_id);
create index ai_citations_owner_idx on public.ai_citations(owner_id);
create index ai_citations_chunk_idx on public.ai_citations(chunk_id) where chunk_id is not null;
create index ai_citations_ref_idx on public.ai_citations(reference_id) where reference_id is not null;

create table public.ai_feedback (
  id         uuid primary key default gen_random_uuid(),
  run_id     uuid not null references public.ai_runs(id) on delete cascade,
  owner_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  rating     text not null check (rating in ('helpful', 'needs_correction', 'unsafe_or_inaccurate')),
  comment    text check (char_length(comment) <= 2000),
  created_at timestamptz not null default now()
);
create index ai_feedback_run_idx on public.ai_feedback(run_id);
create index ai_feedback_owner_idx on public.ai_feedback(owner_id, created_at desc);

create table public.safety_events (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  run_id            uuid references public.ai_runs(id) on delete set null,
  event_type        text not null check (event_type in (
    'pii_redacted', 'high_risk_red_flag_detected', 'downgrade_blocked',
    'unverified_citation_stripped', 'state_integrity_violation',
    'validation_failed', 'provider_unavailable', 'clinician_safety_report'
  )),
  severity          text not null default 'medium' check (severity in ('info', 'medium', 'high', 'critical')),
  redacted_detail   text not null check (char_length(redacted_detail) between 2 and 500),
  reviewed_by       uuid references public.profiles(id) on delete set null,
  resolution_status text not null default 'open' check (resolution_status in ('open', 'acknowledged', 'resolved')),
  created_at        timestamptz not null default now()
);
create index safety_events_owner_idx on public.safety_events(owner_id, created_at desc);
create index safety_events_status_idx on public.safety_events(resolution_status, created_at desc);
create index safety_events_run_idx on public.safety_events(run_id) where run_id is not null;
create index safety_events_reviewer_idx on public.safety_events(reviewed_by) where reviewed_by is not null;

create table public.usage_records (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  run_id            uuid references public.ai_runs(id) on delete set null,
  workflow          text not null,
  provider          text not null,
  model_registry_id text references public.model_registry(id) on delete set null,
  input_tokens      integer not null default 0 check (input_tokens >= 0),
  output_tokens     integer not null default 0 check (output_tokens >= 0),
  estimated_cost_usd numeric(10, 6) not null default 0 check (estimated_cost_usd >= 0),
  recorded_at       timestamptz not null default now()
);
create index usage_records_owner_idx on public.usage_records(owner_id, recorded_at desc);
create index usage_records_run_idx on public.usage_records(run_id) where run_id is not null;
create index usage_records_model_idx on public.usage_records(model_registry_id) where model_registry_id is not null;

-- ---------------------------------------------------------------------------
-- 5. Enable Row Level Security & Grants
-- ---------------------------------------------------------------------------
alter table public.clinical_cases enable row level security;
alter table public.case_findings enable row level security;
alter table public.case_differentials enable row level security;
alter table public.case_investigations enable row level security;
alter table public.case_management_plans enable row level security;
alter table public.clinical_documents enable row level security;
alter table public.clinical_pathways enable row level security;
alter table public.pathway_reviews enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.model_registry enable row level security;
alter table public.prompt_versions enable row level security;
alter table public.ai_sessions enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_runs enable row level security;
alter table public.ai_citations enable row level security;
alter table public.ai_feedback enable row level security;
alter table public.safety_events enable row level security;
alter table public.usage_records enable row level security;

revoke all on public.clinical_cases, public.case_findings, public.case_differentials,
  public.case_investigations, public.case_management_plans, public.clinical_documents,
  public.clinical_pathways, public.pathway_reviews, public.knowledge_chunks,
  public.model_registry, public.prompt_versions, public.ai_sessions, public.ai_messages,
  public.ai_runs, public.ai_citations, public.ai_feedback, public.safety_events,
  public.usage_records from anon, authenticated;

-- Clinical cases & private children: owner-only CRUD; child writes validate case ownership
grant select, insert, update, delete on public.clinical_cases to authenticated;
grant select, insert, update, delete on public.case_findings, public.case_differentials,
  public.case_investigations, public.case_management_plans, public.clinical_documents to authenticated;

create policy clinical_cases_owner_all on public.clinical_cases for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy case_findings_owner_select on public.case_findings for select to authenticated
  using (owner_id = (select auth.uid()));
create policy case_findings_owner_insert on public.case_findings for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_findings_owner_update on public.case_findings for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_findings_owner_delete on public.case_findings for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy case_differentials_owner_select on public.case_differentials for select to authenticated
  using (owner_id = (select auth.uid()));
create policy case_differentials_owner_insert on public.case_differentials for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_differentials_owner_update on public.case_differentials for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_differentials_owner_delete on public.case_differentials for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy case_investigations_owner_select on public.case_investigations for select to authenticated
  using (owner_id = (select auth.uid()));
create policy case_investigations_owner_insert on public.case_investigations for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_investigations_owner_update on public.case_investigations for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_investigations_owner_delete on public.case_investigations for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy case_management_plans_owner_select on public.case_management_plans for select to authenticated
  using (owner_id = (select auth.uid()));
create policy case_management_plans_owner_insert on public.case_management_plans for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_management_plans_owner_update on public.case_management_plans for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy case_management_plans_owner_delete on public.case_management_plans for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy clinical_documents_owner_select on public.clinical_documents for select to authenticated
  using (owner_id = (select auth.uid()));
create policy clinical_documents_owner_insert on public.clinical_documents for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy clinical_documents_owner_update on public.clinical_documents for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid()))
  );
create policy clinical_documents_owner_delete on public.clinical_documents for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Pathways & knowledge chunks: published readable by clinicians; drafts/reviews gated by content.edit / content.approve
grant select on public.clinical_pathways, public.pathway_reviews, public.knowledge_chunks to authenticated;
grant update (title, summary, severity_tier, entry_criteria, initial_assessment, monitoring, escalation_criteria) on public.clinical_pathways to authenticated;

create policy clinical_pathways_select on public.clinical_pathways for select to authenticated using (
  status = 'published'
  or (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);
create policy clinical_pathways_editor_update on public.clinical_pathways for update to authenticated
  using (
    (select private.has_permission('content.edit'))
    and status in ('draft', 'submitted')
  )
  with check (
    (select private.has_permission('content.edit'))
    and status in ('draft', 'submitted')
  );

create policy pathway_reviews_select on public.pathway_reviews for select to authenticated using (
  (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);

create policy knowledge_chunks_select on public.knowledge_chunks for select to authenticated using (
  approval_status = 'published'
  or (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);

-- AI governance & runs
grant select on public.model_registry to authenticated;
grant select, update on public.model_registry to authenticated;
grant select, insert, update on public.prompt_versions to authenticated;
grant select, insert, delete on public.ai_sessions to authenticated;
grant select, insert on public.ai_messages, public.ai_runs, public.ai_citations, public.ai_feedback, public.usage_records to authenticated;
grant select, insert, update on public.safety_events to authenticated;

create policy model_registry_select on public.model_registry for select to authenticated using (
  is_enabled = true or (select private.has_permission('ai.manage'))
);
create policy model_registry_admin_update on public.model_registry for update to authenticated
  using ((select private.has_permission('ai.manage')))
  with check ((select private.has_permission('ai.manage')));

create policy prompt_versions_select on public.prompt_versions for select to authenticated using (
  status = 'active' or (select private.has_permission('ai.manage'))
);
create policy prompt_versions_admin_insert on public.prompt_versions for insert to authenticated
  with check ((select private.has_permission('ai.manage')));
create policy prompt_versions_admin_update on public.prompt_versions for update to authenticated
  using ((select private.has_permission('ai.manage')))
  with check ((select private.has_permission('ai.manage')));

create policy ai_sessions_owner_select on public.ai_sessions for select to authenticated
  using (owner_id = (select auth.uid()));
create policy ai_sessions_owner_insert on public.ai_sessions for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (case_id is null or exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid())))
  );
create policy ai_sessions_owner_delete on public.ai_sessions for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy ai_messages_owner_select on public.ai_messages for select to authenticated
  using (owner_id = (select auth.uid()));
create policy ai_messages_owner_insert on public.ai_messages for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.ai_sessions s where s.id = session_id and s.owner_id = (select auth.uid()))
  );

create policy ai_runs_select on public.ai_runs for select to authenticated using (
  owner_id = (select auth.uid()) or (select private.has_permission('ai.manage'))
);
create policy ai_runs_owner_insert on public.ai_runs for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (case_id is null or exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid())))
    and (session_id is null or exists (select 1 from public.ai_sessions s where s.id = session_id and s.owner_id = (select auth.uid())))
  );

create policy ai_citations_owner_select on public.ai_citations for select to authenticated
  using (owner_id = (select auth.uid()));
create policy ai_citations_owner_insert on public.ai_citations for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.ai_runs r where r.id = run_id and r.owner_id = (select auth.uid()))
  );

create policy ai_feedback_owner_select on public.ai_feedback for select to authenticated
  using (owner_id = (select auth.uid()));
create policy ai_feedback_owner_insert on public.ai_feedback for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.ai_runs r where r.id = run_id and r.owner_id = (select auth.uid()))
  );

create policy safety_events_select on public.safety_events for select to authenticated using (
  owner_id = (select auth.uid()) or (select private.has_permission('ai.manage'))
);
create policy safety_events_owner_insert on public.safety_events for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (run_id is null or exists (select 1 from public.ai_runs r where r.id = run_id and r.owner_id = (select auth.uid())))
  );
create policy safety_events_admin_update on public.safety_events for update to authenticated
  using ((select private.has_permission('ai.manage')))
  with check ((select private.has_permission('ai.manage')));

create policy usage_records_select on public.usage_records for select to authenticated using (
  owner_id = (select auth.uid()) or (select private.has_permission('ai.manage'))
);
create policy usage_records_owner_insert on public.usage_records for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (run_id is null or exists (select 1 from public.ai_runs r where r.id = run_id and r.owner_id = (select auth.uid())))
  );

-- ---------------------------------------------------------------------------
-- 6. RAG Chunk Sync & Hybrid Retrieval Functions
-- ---------------------------------------------------------------------------
create or replace function private.sync_topic_chunks(p_topic_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_topic record;
  v_ref record;
  v_count integer := 0;
begin
  select t.id, t.title, t.status, t.current_version, t.next_review_at, s.slug as specialty_slug
  into v_topic
  from public.topics t
  join public.specialties s on s.id = t.specialty_id
  where t.id = p_topic_id;

  if not found then
    return 0;
  end if;

  if v_topic.status <> 'published' then
    update public.knowledge_chunks
    set approval_status = 'archived'
    where topic_id = p_topic_id and approval_status = 'published';
    return 0;
  end if;

  select tr.reference_id, cr.title, cr.publisher, cr.source_type, cr.publication_year, cr.licence, cr.evidence_level
  into v_ref
  from public.topic_references tr
  join public.clinical_references cr on cr.id = tr.reference_id
  where tr.topic_id = p_topic_id
  order by tr.citation_note nulls last
  limit 1;

  delete from public.knowledge_chunks where topic_id = p_topic_id;

  insert into public.knowledge_chunks (
    source_kind, topic_id, reference_id, specialty_slug, mode, section_key,
    source_title, publisher, source_type, publication_year, review_date,
    version_num, evidence_category, licence, approval_status, chunk_index,
    chunk_text, section_meta
  )
  select
    'topic_section',
    p_topic_id,
    v_ref.reference_id,
    v_topic.specialty_slug,
    ts.mode,
    ts.section_key,
    v_topic.title || ' — ' || ts.title,
    coalesce(v_ref.publisher, 'MEDIQ Psychiatry Editorial'),
    coalesce(v_ref.source_type, 'guideline'),
    v_ref.publication_year,
    v_topic.next_review_at,
    v_topic.current_version,
    coalesce(v_ref.evidence_level, 'specialist_reviewed'),
    coalesce(v_ref.licence, 'Verify publisher terms'),
    'published',
    ts.sort_order,
    left(ts.body_markdown, 11500),
    jsonb_build_object('topic_id', p_topic_id, 'section_key', ts.section_key, 'mode', ts.mode)
  from public.topic_sections ts
  where ts.topic_id = p_topic_id and char_length(ts.body_markdown) >= 10;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function private.sync_pathway_chunks(p_pathway_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_p record;
  v_body text;
  v_ref jsonb;
begin
  select p.*, s.slug as specialty_slug
  into v_p
  from public.clinical_pathways p
  join public.specialties s on s.id = p.specialty_id
  where p.id = p_pathway_id;

  if not found then
    return 0;
  end if;

  if v_p.status <> 'published' then
    update public.knowledge_chunks
    set approval_status = 'archived'
    where pathway_id = p_pathway_id and approval_status = 'published';
    return 0;
  end if;

  delete from public.knowledge_chunks where pathway_id = p_pathway_id;
  v_ref := coalesce(v_p.references_meta -> 0, '{}'::jsonb);

  v_body := left(
    v_p.summary || E'\n\nEntry criteria: ' || array_to_string(v_p.entry_criteria, '; ')
    || E'\nInitial assessment: ' || array_to_string(v_p.initial_assessment, '; ')
    || E'\nMonitoring: ' || array_to_string(v_p.monitoring, '; ')
    || E'\nEscalation: ' || array_to_string(v_p.escalation_criteria, '; '),
    11500
  );

  insert into public.knowledge_chunks (
    source_kind, pathway_id, specialty_slug, mode, section_key,
    source_title, publisher, source_type, review_date,
    version_num, evidence_category, licence, approval_status, chunk_index,
    chunk_text, section_meta
  ) values (
    'pathway',
    p_pathway_id,
    v_p.specialty_slug,
    'pathway',
    v_p.slug,
    'Pathway: ' || v_p.title,
    coalesce(nullif(v_ref ->> 'publisher', ''), 'MEDIQ Psychiatry Editorial'),
    'pathway',
    v_p.next_review_at,
    v_p.current_version,
    'specialist_reviewed_pathway',
    coalesce(nullif(v_ref ->> 'licence', ''), 'Verify publisher terms'),
    'published',
    1,
    v_body,
    jsonb_build_object('pathway_id', p_pathway_id, 'slug', v_p.slug, 'severity_tier', v_p.severity_tier)
  );

  return 1;
end;
$$;

-- Trigger on topics / clinical_pathways to keep knowledge_chunks strictly aligned with published state
create or replace function private.handle_topic_publish_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' or old.status = 'published' then
    perform private.sync_topic_chunks(new.id);
  end if;
  return new;
end;
$$;

create trigger topics_sync_rag_chunks
  after update of status, current_version on public.topics
  for each row execute function private.handle_topic_publish_sync();

create or replace function private.handle_pathway_publish_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' or old.status = 'published' then
    perform private.sync_pathway_chunks(new.id);
  end if;
  return new;
end;
$$;

create trigger clinical_pathways_sync_rag_chunks
  after update of status, current_version on public.clinical_pathways
  for each row execute function private.handle_pathway_publish_sync();

-- Hybrid / FTS retrieval (SECURITY INVOKER — RLS always restricts clinicians to published rows)
create or replace function public.match_knowledge_chunks(
  p_query text,
  p_specialty text default 'psychiatry',
  p_limit integer default 8
) returns table (
  id uuid,
  source_kind text,
  topic_id uuid,
  pathway_id uuid,
  reference_id uuid,
  source_title text,
  publisher text,
  source_type text,
  publication_year smallint,
  review_date timestamptz,
  version_num integer,
  licence text,
  chunk_text text,
  section_meta jsonb,
  rank real
)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select websearch_to_tsquery('english', left(coalesce(nullif(trim(p_query), ''), 'psychiatry'), 300)) as tsq
  )
  select
    kc.id,
    kc.source_kind,
    kc.topic_id,
    kc.pathway_id,
    kc.reference_id,
    kc.source_title,
    kc.publisher,
    kc.source_type,
    kc.publication_year,
    kc.review_date,
    kc.version_num,
    kc.licence,
    kc.chunk_text,
    kc.section_meta,
    (
      coalesce(ts_rank_cd(kc.search_vector, q.tsq), 0.0)
      + case when kc.source_type in ('guideline', 'official_classification', 'pathway') then 0.05 else 0.0 end
    )::real as rank
  from public.knowledge_chunks kc, q
  where kc.specialty_slug = coalesce(nullif(trim(p_specialty), ''), 'psychiatry')
    and kc.approval_status = 'published'
    and (
      kc.search_vector @@ q.tsq
      or trim(coalesce(p_query, '')) = ''
    )
  order by rank desc, kc.review_date desc nulls last, kc.chunk_index asc
  limit least(greatest(coalesce(p_limit, 8), 1), 25);
$$;

-- ---------------------------------------------------------------------------
-- 7. Pathway Editorial RPCs (MFA aal2 + separation of content.edit & content.approve)
-- ---------------------------------------------------------------------------
create or replace function private.editor_submit_pathway(
  p_pathway_id uuid,
  p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_status text;
  v_version integer;
  v_refs integer;
begin
  if not private.has_permission('content.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select status, current_version, jsonb_array_length(references_meta)
  into v_status, v_version, v_refs
  from public.clinical_pathways where id = p_pathway_id for update;

  if not found then
    raise exception 'pathway not found' using errcode = 'P0002';
  end if;
  if v_status <> 'draft' then
    raise exception 'only draft pathways can be submitted' using errcode = '22023';
  end if;
  if coalesce(v_refs, 0) < 1 then
    raise exception 'at least one cited reference is required before pathway submission' using errcode = '22023';
  end if;

  update public.clinical_pathways set status = 'submitted' where id = p_pathway_id;
  insert into public.pathway_reviews (pathway_id, version, from_status, to_status, actor_id, note)
  values (p_pathway_id, v_version, v_status, 'submitted', uid, nullif(trim(coalesce(p_note, '')), ''));

  perform private.log_audit('pathway.submitted', 'clinical_pathway', p_pathway_id::text, jsonb_build_object('version', v_version));
end;
$$;

create or replace function private.editor_review_pathway(
  p_pathway_id uuid,
  p_to_status text,
  p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_status text;
  v_version integer;
  v_interval smallint;
  v_refs integer;
begin
  if not private.has_permission('content.approve') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_to_status not in ('draft', 'approved', 'published', 'archived') then
    raise exception 'invalid target status' using errcode = '22023';
  end if;

  select status, current_version, review_interval_months, jsonb_array_length(references_meta)
  into v_status, v_version, v_interval, v_refs
  from public.clinical_pathways where id = p_pathway_id for update;

  if not found then
    raise exception 'pathway not found' using errcode = 'P0002';
  end if;

  if p_to_status in ('approved', 'published') then
    if v_status not in ('submitted', 'approved') then
      raise exception 'pathway must be submitted before approval or publication' using errcode = '22023';
    end if;
    if coalesce(v_refs, 0) < 1 then
      raise exception 'cannot publish pathway without references' using errcode = '22023';
    end if;
  end if;

  update public.clinical_pathways
  set
    status = p_to_status,
    reviewer_id = case when p_to_status in ('approved', 'published', 'draft') then uid else reviewer_id end,
    approved_at = case when p_to_status in ('approved', 'published') then coalesce(approved_at, now()) else approved_at end,
    published_at = case when p_to_status = 'published' then now() else published_at end,
    next_review_at = case when p_to_status = 'published' then now() + make_interval(months => v_interval) else next_review_at end
  where id = p_pathway_id;

  insert into public.pathway_reviews (pathway_id, version, from_status, to_status, actor_id, note)
  values (p_pathway_id, v_version, v_status, p_to_status, uid, nullif(trim(coalesce(p_note, '')), ''));

  perform private.log_audit('pathway.' || p_to_status, 'clinical_pathway', p_pathway_id::text, jsonb_build_object('from_status', v_status, 'version', v_version));
end;
$$;

create or replace function private.editor_reopen_pathway(
  p_pathway_id uuid,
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
  from public.clinical_pathways where id = p_pathway_id for update;

  if not found then
    raise exception 'pathway not found' using errcode = 'P0002';
  end if;
  if v_status not in ('published', 'approved', 'archived') then
    raise exception 'only published, approved or archived pathways can be reopened' using errcode = '22023';
  end if;

  v_version := v_version + 1;
  update public.clinical_pathways
  set status = 'draft', current_version = v_version
  where id = p_pathway_id;

  insert into public.pathway_reviews (pathway_id, version, from_status, to_status, actor_id, note)
  values (p_pathway_id, v_version, v_status, 'draft', uid, coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Reopened for specialist revision'));

  perform private.log_audit('pathway.reopened', 'clinical_pathway', p_pathway_id::text, jsonb_build_object('new_version', v_version));
  return v_version;
end;
$$;

create or replace function public.editor_submit_pathway(p_pathway_id uuid, p_note text default null)
returns void language sql security invoker set search_path = '' as $$
  select private.editor_submit_pathway(p_pathway_id, p_note);
$$;

create or replace function public.editor_review_pathway(p_pathway_id uuid, p_to_status text, p_note text default null)
returns void language sql security invoker set search_path = '' as $$
  select private.editor_review_pathway(p_pathway_id, p_to_status, p_note);
$$;

create or replace function public.editor_reopen_pathway(p_pathway_id uuid, p_note text default null)
returns integer language sql security invoker set search_path = '' as $$
  select private.editor_reopen_pathway(p_pathway_id, p_note);
$$;

revoke all on function private.sync_topic_chunks(uuid),
  private.sync_pathway_chunks(uuid),
  private.editor_submit_pathway(uuid, text),
  private.editor_review_pathway(uuid, text, text),
  private.editor_reopen_pathway(uuid, text),
  public.match_knowledge_chunks(text, text, integer),
  public.editor_submit_pathway(uuid, text),
  public.editor_review_pathway(uuid, text, text),
  public.editor_reopen_pathway(uuid, text) from public, anon;

grant execute on function public.match_knowledge_chunks(text, text, integer),
  private.editor_submit_pathway(uuid, text),
  private.editor_review_pathway(uuid, text, text),
  private.editor_reopen_pathway(uuid, text),
  public.editor_submit_pathway(uuid, text),
  public.editor_review_pathway(uuid, text, text),
  public.editor_reopen_pathway(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Seed Model Registry, Active Prompts & 12 Psychiatry Clinical Pathways
--    (Pathways begin in 'submitted' pending specialist MFA approval)
-- ---------------------------------------------------------------------------
insert into public.model_registry (
  id, provider, model_id, display_name, env_key_name, capabilities, context_limit,
  input_cost_per_1m, output_cost_per_1m, latency_class, clinical_eval_status,
  permitted_workflows, allow_fallback_in_high_risk, is_enabled, is_default_for_clinical
) values
  (
    'anthropic:claude-sonnet-4-5', 'anthropic', 'claude-sonnet-4-5-20250929',
    'Claude Sonnet 4.5 (High Acuity Reasoning)', 'ANTHROPIC_API_KEY',
    '{"reasoning":true,"structured_output":true,"citations":true,"tier":"high_acuity"}'::jsonb,
    200000, 3.0000, 15.0000, 'medium', 'approved_clinical',
    array['case_analyse','case_differential','case_formulation','case_document','clinical_explain'],
    false, true, true
  ),
  (
    'openai:gpt-4o', 'openai', 'gpt-4o',
    'OpenAI GPT-4o (High Acuity Reasoning)', 'OPENAI_API_KEY',
    '{"reasoning":true,"structured_output":true,"citations":true,"tier":"high_acuity"}'::jsonb,
    128000, 2.5000, 10.0000, 'medium', 'approved_clinical',
    array['case_analyse','case_differential','case_formulation','case_document','clinical_explain'],
    false, true, false
  ),
  (
    'google:gemini-2.5-pro', 'google', 'gemini-2.5-pro',
    'Gemini 2.5 Pro (High Acuity Reasoning)', 'GEMINI_API_KEY',
    '{"reasoning":true,"structured_output":true,"citations":true,"tier":"high_acuity"}'::jsonb,
    1000000, 1.2500, 10.0000, 'medium', 'approved_clinical',
    array['case_analyse','case_differential','case_formulation','case_document','clinical_explain'],
    false, true, false
  ),
  (
    'openai:gpt-4o-mini', 'openai', 'gpt-4o-mini',
    'GPT-4o mini (Standard Drafting)', 'OPENAI_API_KEY',
    '{"reasoning":false,"structured_output":true,"citations":true,"tier":"standard"}'::jsonb,
    128000, 0.1500, 0.6000, 'low', 'approved_low_risk',
    array['case_document','clinical_explain'],
    false, true, false
  ),
  (
    'google:gemini-2.5-flash', 'google', 'gemini-2.5-flash',
    'Gemini 2.5 Flash (Standard Drafting)', 'GEMINI_API_KEY',
    '{"reasoning":false,"structured_output":true,"citations":true,"tier":"standard"}'::jsonb,
    1000000, 0.3000, 2.5000, 'low', 'approved_low_risk',
    array['case_document','clinical_explain'],
    false, true, false
  ),
  (
    'openai-compat:open-clinical', 'openai_compatible', 'meta-llama/Llama-3.3-70B-Instruct',
    'Self-Hosted / Open Weights (Configurable)', 'OPENAI_COMPATIBLE_API_KEY',
    '{"reasoning":true,"structured_output":true,"citations":true,"tier":"standard"}'::jsonb,
    128000, 0.0000, 0.0000, 'medium', 'pending_evaluation',
    array['case_document','clinical_explain'],
    false, false, false
  )
on conflict (id) do nothing;

-- Fallback links among high-acuity peer models only (never silent downgrade)
update public.model_registry set fallback_model_id = 'openai:gpt-4o' where id = 'anthropic:claude-sonnet-4-5' and fallback_model_id is null;
update public.model_registry set fallback_model_id = 'google:gemini-2.5-pro' where id = 'openai:gpt-4o' and fallback_model_id is null;
update public.model_registry set fallback_model_id = 'anthropic:claude-sonnet-4-5' where id = 'google:gemini-2.5-pro' and fallback_model_id is null;

insert into public.prompt_versions (workflow, version, system_prompt, output_schema_version, status) values
  (
    'case_analyse', 1,
    'You are MEDIQ Clinical Intelligence for Postgraduate Psychiatry. Return strict JSON only. Preserve finding states strictly: never infer absent from unrecorded or not_assessed facts. Separate likely, plausible, and dangerous alternatives. Never fabricate citations or ICD codes outside supplied context.',
    'v1', 'active'
  ),
  (
    'case_differential', 1,
    'Generate a structured psychiatric differential separated into likely, plausible, and dangerous diagnoses using only case findings, deterministic safety alerts, and provided WHO ICD-11 / retrieved RAG context. Do not fabricate probability numbers or unprovided citations.',
    'v1', 'active'
  ),
  (
    'case_formulation', 1,
    'Draft a structured biopsychosocial and diagnostic psychiatric formulation citing verified findings, predisposing/precipitating/perpetuating/protective factors, uncertainty, and missing history.',
    'v1', 'active'
  ),
  (
    'case_document', 1,
    'Generate a structured clinical documentation draft labelled clearly as DRAFT FOR CLINICIAN REVIEW. Never invent clinical values not recorded in the case.',
    'v1', 'active'
  ),
  (
    'clinical_explain', 1,
    'Provide structured educational clinical explanations grounded strictly in retrieved MEDIQ library sources and WHO ICD-11 concepts.',
    'v1', 'active'
  )
on conflict (workflow, version) do nothing;

-- Seed all 12 Psychiatry Clinical Pathways (Blueprint §24) in 'submitted' status pending specialist MFA sign-off
insert into public.clinical_pathways (
  specialty_id, slug, title, summary, severity_tier, status, current_version, review_interval_months,
  entry_criteria, initial_assessment, red_flags, decision_branches, investigations, management_options,
  monitoring, escalation_criteria, linked_icd_entities, references_meta
)
select
  s.id,
  v.slug,
  v.title,
  v.summary,
  v.severity_tier,
  'submitted',
  1,
  v.review_interval_months,
  v.entry_criteria,
  v.initial_assessment,
  v.red_flags,
  v.decision_branches,
  v.investigations,
  v.management_options,
  v.monitoring,
  v.escalation_criteria,
  v.linked_icd_entities,
  v.references_meta
from public.specialties s
cross join (values
  (
    'first-episode-psychosis',
    'First-episode psychosis (FEP)',
    'Structured evaluation of new-onset hallucinations, delusions, formal thought disorder or disorganised behaviour, excluding organic, substance-induced and affective causes.',
    'urgent', 6,
    array['New-onset psychotic symptoms without prior antipsychotic exposure or established primary psychotic diagnosis'],
    array['Onset timeline and prodromal course', 'Detailed MSE including thought content, perceptual abnormalities and insight', 'Medical/neurological screen and vitals', 'Comprehensive substance and medication history', 'Collateral history and functional baseline', 'Self-harm and aggression risk screen'],
    '[{"trigger":"Fever, focal neurological deficit, seizures or acute confusion","action":"Prioritise urgent medical/neurological workup for encephalitis, delirium or intracranial pathology before primary psychosis attribution"},{"trigger":"Active suicidal or command hallucination risk to self/others","action":"Escalate immediately to safe supervised environment and specialist crisis team"}]'::jsonb,
    '[{"step":"Exclude medical & substance triggers","options":["Normal medical/neuro exam & vitals -> proceed to primary vs mood-psychosis evaluation","Abnormal vitals, neuro signs, acute onset or fluctuating sensorium -> activate Delirium / Organic workup"]},{"step":"Evaluate duration & mood symptoms","options":["Prominent manic/depressive syndrome -> evaluate affective psychosis","Primary psychotic cluster meeting WHO ICD-11 duration -> review Schizophrenia-spectrum criteria & Early Intervention care"]}]'::jsonb,
    '[{"name":"CBC, CMP (electrolytes, RFT, LFT), TSH, fasting glucose & lipids","urgency":"urgent","rationale":"Exclude metabolic/endocrine causes and capture pre-antipsychotic baseline"},{"name":"Urine drug screen","urgency":"urgent","rationale":"Screen cannabis, amphetamine, and stimulant triggers"},{"name":"12-lead ECG (baseline QTc)","urgency":"urgent","rationale":"Baseline cardiac interval assessment prior to antipsychotic consideration"},{"name":"Brain MRI / autoimmune panel","urgency":"routine","rationale":"Consider when neurological signs, atypical age or rapid progression are present"}]'::jsonb,
    '[{"phase":"Initial stabilisation","option":"Ensure calm low-stimulation setting, build therapeutic alliance and address acute distress"},{"phase":"Pharmacological consideration","option":"Review start-low antipsychotic options with baseline metabolic monitoring in collaboration with senior psychiatrist"},{"phase":"Psychosocial & family","option":"Engage family psychoeducation, early intervention support and duration-of-untreated-psychosis reduction"}]'::jsonb,
    array['Serial vitals and acute behavioural safety observations', 'Extrapyramidal symptom watch (acute dystonia, akathisia)', 'Baseline weight/BMI, fasting glucose, lipids and QTc prior to longitudinal therapy'],
    array['Emergence of catatonic stupor, NMS features, acute self-harm intent or inability to maintain oral hydration'],
    '[{"code":"6A20","title":"Schizophrenia"},{"code":"6A23","title":"Acute and transient psychotic disorder"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Schizophrenia and other primary psychotic disorders","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"NICE CG178 · Psychosis and schizophrenia in adults","publisher":"NICE","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'acute-mania',
    'Acute mania',
    'Rapid triage and medical/psychiatric workup of elevated/irritable mood, decreased need for sleep, pressured speech, grandiosity and behavioural disinhibition.',
    'urgent', 6,
    array['Persistently elevated, expansive or irritable mood with increased goal-directed energy plus sleep reduction and functional impairment'],
    array['Rule out intoxication (stimulants, steroids) and hyperthyroidism/CNS causes', 'Assess sleep duration, psychosis, impulsivity and medical exhaustion', 'Baseline risk to self/others and financial/reputational vulnerability', 'Prior affective episodes and response to mood stabilisers/antipsychotics'],
    '[{"trigger":"Severe dehydration, exhaustion, high fever or delirium features (bell/excited mania)","action":"Escalate urgently to inpatient medical-psychiatric co-management"},{"trigger":"Psychotic features, command hallucinations or severe agitation","action":"Initiate safe observation level and senior psychiatrist review"}]'::jsonb,
    '[{"step":"Assess safety & insight","options":["Retained behavioural control & reliable caregiver -> consider intensive outpatient crisis review","Severe impairment, psychosis, or danger -> consider inpatient stabilisation"]},{"step":"Screen secondary mania","options":["Recent corticosteroid, thyroid abnormality or stimulant exposure -> treat/address precipitating agent alongside symptom control"]}]'::jsonb,
    '[{"name":"CBC, electrolytes, RFT, LFT, TSH","urgency":"stat","rationale":"Rule out thyrotoxicosis and establish renal/hepatic baseline before mood stabilisers"},{"name":"Urine toxicology & pregnancy test (if applicable)","urgency":"stat","rationale":"Assess stimulant triggers and teratogenic risk prior to valproate/lithium discussion"},{"name":"12-lead ECG","urgency":"urgent","rationale":"Baseline prior to acute antipsychotic administration"}]'::jsonb,
    '[{"phase":"De-escalation & milieu","option":"Provide low-stimulation environment, predictable routine, hydration and sleep restoration"},{"phase":"Acute medical consideration","option":"Review mood stabiliser / atypical antipsychotic considerations and taper precipitating antidepressants if clinically indicated"}]'::jsonb,
    array['Oral fluid intake and nutritional balance', 'Sleep hours per 24h and motor restlessness', 'Suicidal shift during rapid mood cycling'],
    array['Delirious mania, refractory agitation, medical instability or inability to maintain safe outpatient supervision'],
    '[{"code":"6A60","title":"Bipolar type I disorder"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Bipolar or related disorders","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"IPS Clinical Practice Guidelines · Bipolar Affective Disorder","publisher":"Indian Psychiatric Society","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'severe-depression',
    'Severe depressive episode',
    'Structured evaluation of severe depressive syndrome with functional collapse, psychotic or melancholic features, oral-intake compromise or self-harm risk.',
    'urgent', 6,
    array['Severe depressed mood/anhedonia with psychomotor change, psychotic symptoms, poor oral intake or significant suicidal risk'],
    array['Differentiate unipolar depression vs bipolar depression (screen past hypomania/mania)', 'Assess psychotic mood-congruent/incongruent features and catatonic signs', 'Screen medical contributors (hypothyroidism, B12, anaemia, chronic illness)', 'Assess fluid/nutritional intake and suicide/self-neglect risk'],
    '[{"trigger":"Refusal of food/fluids, catatonic signs or severe weight loss","action":"Urgent medical-psychiatric review; evaluate dehydration, electrolytes and ECT consideration"},{"trigger":"Active suicidal ideation with plan/intent or depressive psychosis (e.g. Cotard/guilt delusions)","action":"Escalate to immediate continuous safety observation and inpatient psychiatric assessment"}]'::jsonb,
    '[{"step":"Check bipolarity & psychosis","options":["Unipolar non-psychotic without acute danger -> review structured biopsychosocial plan & close follow-up","Psychotic depression, bipolar depression or acute food refusal -> escalate to inpatient/specialist review"]}]'::jsonb,
    '[{"name":"CBC, electrolytes, RFT, LFT, TSH, Vitamin B12/folate","urgency":"urgent","rationale":"Screen reversible medical contributors and hydration status"},{"name":"ECG","urgency":"routine","rationale":"Baseline if tricyclics, citalopram/escitalopram or antipsychotic augmentation are considered"}]'::jsonb,
    '[{"phase":"Safety & medical support","option":"Address suicide risk safety plan, caregiver engagement, hydration and nutrition"},{"phase":"Therapeutic considerations","option":"Coordinate evidence-based pharmacotherapy and structured psychotherapy considerations with specialist supervision"}]'::jsonb,
    array['Early emergence of agitation or suicidal thoughts after treatment initiation', 'Sleep, appetite and oral fluid intake', 'Screen for affective switch if bipolar vulnerability exists'],
    array['Imminent self-harm risk, medical dehydration, catatonia or worsening psychosis'],
    '[{"code":"6A70","title":"Single episode depressive disorder"},{"code":"6A71","title":"Recurrent depressive disorder"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Depressive disorders","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"NICE NG222 · Depression in adults","publisher":"NICE","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'suicidal-behaviour',
    'Suicidal behaviour and risk assessment',
    'Emergency psychiatric triage of suicidal ideation, intent, plan, recent attempt, protective/risk factors and immediate disposition safety.',
    'emergency', 6,
    array['Reported suicidal ideation, intent, preparatory behaviour or recent self-harm/attempt'],
    array['Medical stabilisation FIRST after any overdose, hanging, laceration or ingestion', 'Characterise ideation, plan specificity, lethality, access to lethal means and intent', 'Assess acute precipitants, agitation, hopelessness, intoxication and social support', 'Avoid reliance on numerical risk-prediction scores alone; use structured clinical formulation'],
    '[{"trigger":"Recent toxic ingestion, physical trauma, altered sensorium or unstable vitals","action":"Immediate emergency medical resuscitation and toxicology/medical clearance BEFORE psychiatric disposition"},{"trigger":"Persistent intent, active plan, access to lethal means, severe psychosis or inability to collaborate on safety","action":"Maintain continuous 1:1 visual safety observation, remove means, notify senior clinician and admit/escalate"}]'::jsonb,
    '[{"step":"Medical clearance & immediate safety","options":["Unstable vitals or acute ingestion -> Emergency Medicine stabilisation first","Medically stable -> Conduct private, empathetic structured psychosocial & suicide safety assessment"]},{"step":"Disposition decision","options":["High acute intent/psychosis/poor support -> Inpatient psychiatric observation","No acute intent, cooperative safety plan & reliable family/means restriction -> Intensive close follow-up plan"]}]'::jsonb,
    '[{"name":"Toxicology / paracetamol / salicylate levels & ECG","urgency":"stat","rationale":"Mandatory when ingestion cannot be reliably excluded"},{"name":"Targeted medical labs based on attempt method","urgency":"stat","rationale":"Evaluate organ toxicity, electrolytes and metabolic status"}]'::jsonb,
    '[{"phase":"Environmental safety","option":"Remove ligature hazards, sharp objects and medication access; ensure continuous observation when indicated"},{"phase":"Collaborative safety planning","option":"Co-create structured coping strategies, crisis contacts, caregiver involvement and means-restriction steps"}]'::jsonb,
    array['Continuous observation logs in high-risk patients', 'Post-discharge 48–72 hour contact follow-up'],
    array['Attempted absconding, worsening agitation, acute psychosis or caregiver inability to maintain means restriction'],
    '[{"code":"MB26.A","title":"Suicidal ideation"}]'::jsonb,
    '[{"title":"NICE NG225 · Self-harm: assessment, management and preventing recurrence","publisher":"NICE","licence":"Verify publisher terms"},{"title":"WHO mhGAP Intervention Guide · Self-Harm / Suicide","publisher":"World Health Organization","licence":"CC BY-NC-SA 3.0 IGO"}]'::jsonb
  ),
  (
    'acute-agitation',
    'Acute agitation',
    'Time-critical management of severe behavioural agitation balancing verbal de-escalation, medical/organic cause exclusion and least-restrictive safety.',
    'emergency', 6,
    array['Escalating psychomotor restlessness, verbal/physical aggression or acute inability to maintain safety during assessment'],
    array['Ensure environmental safety and exit access for patient and staff', 'Screen rapidly for medical causes (hypoxia, hypoglycaemia, delirium, head trauma, intoxication/withdrawal)', 'Attempt verbal de-escalation first when feasible and safe'],
    '[{"trigger":"Hypoxia, hypoglycaemia, fever, acute confusion or fluctuating attention","action":"Treat reversible medical emergency immediately; agitation may be delirium"},{"trigger":"Post-medication rigidity, hyperthermia, dystonia or respiratory depression","action":"Stop offending agents, activate emergency resuscitation and evaluate airway/NMS"}]'::jsonb,
    '[{"step":"Etiology triage","options":["Suspected delirium or medical cause -> treat precipitant & obtain urgent medical evaluation","Substance intoxication/withdrawal -> follow alcohol/stimulant withdrawal precautions","Primary psychotic/manic agitation -> structured verbal de-escalation and senior clinical review"]}]'::jsonb,
    '[{"name":"Capillary blood glucose & pulse oximetry (SpO2) immediately","urgency":"stat","rationale":"Exclude hypoglycaemia and hypoxia in every acutely agitated patient"},{"name":"Targeted labs/ECG prior to parenteral neuroleptics where feasible","urgency":"urgent","rationale":"Screen QTc prolongation and electrolyte risk"}]'::jsonb,
    '[{"phase":"Verbal de-escalation","option":"Calm tone, non-threatening posture, minimal audience, clear choices and respectful listening"},{"phase":"Least-restrictive intervention","option":"Avoid mechanical restraint unless immediate physical harm cannot otherwise be prevented; monitor continuously if used"}]'::jsonb,
    array['Airway, respiratory rate, pulse oximetry, BP and consciousness q15–30 min after acute calming', 'Document de-escalation attempts and debriefing'],
    array['Airway compromise, severe hypotension, acute dystonia/laryngospasm or persistent delirium'],
    '[{"code":"MB24.4","title":"Agitation"}]'::jsonb,
    '[{"title":"Project BETA Consensus Guidelines · Agitation Assessment & De-escalation","publisher":"AAEP","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'delirium',
    'Delirium',
    'Urgent medical-psychiatric assessment of acute fluctuating disturbance in attention, awareness and cognition to identify life-threatening organic triggers.',
    'emergency', 6,
    array['Acute onset (hours to days) fluctuating disturbance in attention and awareness compared with baseline'],
    array['Obtain collateral baseline timeline carefully — distinguish from dementia or primary psychosis', 'Inspect vital signs, SpO2, glucose, infection sources, urinary retention, pain and medication list', 'Check anticholinergic burden, sedative withdrawal, metabolic/electrolyte derangements and CNS events'],
    '[{"trigger":"Sepsis signs, hypoxia, focal neurological deficits, meningitis signs or head trauma","action":"Emergency medical/neurological escalation; treat life-threatening aetiology immediately"},{"trigger":"Hypoactive delirium in older adults mistakenly attributed to depression","action":"Perform formal attention screen (e.g., 4AT/CAM) and full medical workup"}]'::jsonb,
    '[{"step":"Identify reversible precipitants (PINCHME)","options":["Infection/Hypoxia/Metabolic -> urgent medical therapy","Medication toxicity or withdrawal -> review all prescriptions, OTC and substances; consider Alcohol Withdrawal pathway if relevant"]}]'::jsonb,
    '[{"name":"Vitals, SpO2, capillary glucose, CBC, electrolytes (Na/Ca), RFT, LFT, urinalysis","urgency":"stat","rationale":"Identify common acute metabolic, hypoxic and infective drivers"},{"name":"CXR, ECG, blood cultures, ABG, neuroimaging","urgency":"urgent","rationale":"Guided by focal findings, sepsis or CNS red flags"}]'::jsonb,
    '[{"phase":"Treat underlying cause & reorient","option":"Treat medical precipitant FIRST; optimise hydration, oxygen, sensory aids (glasses/hearing aids), sleep-wake cues and family presence"},{"phase":"Behavioural safety precautions","option":"Avoid benzodiazepines unless alcohol/sedative withdrawal is present; reserve low-dose short-term pharmacotherapy only if severe danger impairs essential medical care and check QTc"}]'::jsonb,
    array['Serial attention/orientation checks per shift', 'Bowel, bladder, hydration and falls prevention checks'],
    array['Respiratory depression, escalating intracranial signs, sepsis progression or uncontrolled agitation endangering lines/airway'],
    '[{"code":"6D70","title":"Delirium"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Delirium","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"NICE CG103 · Delirium: prevention, diagnosis and management","publisher":"NICE","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'alcohol-withdrawal',
    'Alcohol withdrawal',
    'Risk-stratified management of autonomic hyperactivity, tremor, seizures and delirium tremens following abrupt cessation or reduction of heavy alcohol use.',
    'emergency', 6,
    array['History of regular heavy alcohol intake with abrupt reduction/cessation plus autonomic or neuropsychiatric withdrawal symptoms'],
    array['Establish last drink timing, daily quantity, prior withdrawal seizures or delirium tremens', 'Monitor vital signs and deterministic CIWA-Ar score longitudinally', 'Assess Wernicke encephalopathy triad risk (confusion, ataxia, ophthalmoplegia) BEFORE glucose'],
    '[{"trigger":"Visual/tactile hallucinations, severe disorientation, high fever or severe tachycardia (Delirium Tremens)","action":"Immediate medical emergency care with ICU/HDU monitoring capacity"},{"trigger":"Alcohol withdrawal seizures or signs of Wernicke encephalopathy","action":"Urgent parenteral thiamine consideration prior to carbohydrate/glucose load and acute seizure protocol"}]'::jsonb,
    '[{"step":"Hepatic & seizure-risk stratification","options":["Preserved liver function -> standard long-acting benzodiazepine symptom-triggered considerations","Cirrhosis / elderly / respiratory compromise -> favour shorter-acting agents without active metabolites under inpatient medical review"]}]'::jsonb,
    '[{"name":"Electrolytes (Mg, K, PO4, Na), LFT, CBC, INR, blood glucose, BAL if uncertain","urgency":"stat","rationale":"Correct hypoglycaemia and hypomagnesaemia/hypokalaemia and stage hepatic reserve"}]'::jsonb,
    '[{"phase":"Wernicke prophylaxis & nutrition","option":"Prioritise thiamine prophylaxis BEFORE glucose administration in malnourished/heavy-use presentations"},{"phase":"Symptom-triggered medical care","option":"Coordinate structured CIWA-Ar guided clinician protocols and electrolyte/fluid correction"}]'::jsonb,
    array['Vital signs and deterministic CIWA-Ar trend q1–4h depending on severity', 'Level of consciousness and respiratory drive'],
    array['Refractory withdrawal despite initial benzodiazepine therapy, status epilepticus, severe hypotension or respiratory depression'],
    '[{"code":"6C40.4","title":"Alcohol withdrawal"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Disorders due to use of alcohol","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"NICE CG100 · Alcohol-use disorders: physical complications","publisher":"NICE","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'opioid-withdrawal',
    'Opioid withdrawal',
    'Structured assessment of acute opioid withdrawal, medical complications, overdose risk after tolerance loss and linkage to opioid agonist maintenance.',
    'urgent', 6,
    array['Recent cessation/reduction of opioid use (or antagonist precipitation) with objective autonomic/GI/musculoskeletal withdrawal signs'],
    array['Confirm opioid type (short-acting vs methadone/buprenorphine), route, last use time and concurrent sedative/alcohol use', 'Score objective signs using deterministic COWS criteria', 'Assess pregnancy, HIV/HCV/injection-site infection and co-occurring alcohol/benzodiazepine withdrawal'],
    '[{"trigger":"Altered consciousness, pinpoint pupils or respiratory depression","action":"Treat opioid toxicity/overdose first — withdrawal pathway does NOT apply during acute intoxication"},{"trigger":"Severe vomiting/diarrhoea with electrolyte derangement or concurrent alcohol/sedative withdrawal","action":"Admit for IV hydration and dual withdrawal monitoring"}]'::jsonb,
    '[{"step":"Differentiate uncomplicated vs precipitated withdrawal & dual dependence","options":["Isolated uncomplicated opioid withdrawal -> supportive +/- buprenorphine induction protocol once objective COWS threshold verified","Co-dependent on alcohol/benzodiazepines -> address life-threatening sedative withdrawal simultaneously"]}]'::jsonb,
    '[{"name":"Urine drug screen, electrolytes/RFT, pregnancy test & viral/infection screen","urgency":"urgent","rationale":"Detect polysubstance exposure, dehydration and pregnancy considerations"}]'::jsonb,
    '[{"phase":"Comfort & agonist consideration","option":"Avoid premature buprenorphine before objective withdrawal criteria are met to prevent precipitated withdrawal; discuss long-term OST linkage"},{"phase":"Overdose education","option":"Educate explicitly on loss of opioid tolerance after detoxification and naloxone harm-reduction access"}]'::jsonb,
    array['Serial COWS scores and vital signs', 'Monitor for precipitated withdrawal if partial agonist initiated'],
    array['Concurrent delirium, intractable dehydration, severe pregnancy withdrawal or respiratory depression'],
    '[{"code":"6C43.4","title":"Opioid withdrawal"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Disorders due to use of opioids","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"WHO Guidelines for Psychosocially Assisted Pharmacological Treatment of Opioid Dependence","publisher":"World Health Organization","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'catatonia',
    'Catatonia',
    'Urgent diagnostic and medical evaluation of catatonic syndrome (stupor, mutism, posturing, negativism, echophenomena, excited motor activity) and malignant catatonia.',
    'emergency', 6,
    array['Presence of characteristic psychomotor signs (stupor, mutism, waxy flexibility, negativism, echolalia/echopraxia, posturing or excitement)'],
    array['Perform systematic Bush-Francis Catatonia exam', 'Exclude medical/neurological mimics (anti-NMDA encephalitis, status epilepticus, stroke, metabolic) AND differentiate from NMS', 'Assess oral intake, DVT/PE risk, rhabdomyolysis and autonomic instability'],
    '[{"trigger":"Fever, labile BP, tachycardia, severe rigidity or autonomic instability (Malignant Catatonia / NMS overlap)","action":"Medical emergency — escalate immediately to ICU/senior care, hold dopamine antagonists, check CK and prepare ECT/medical stabilisation"},{"trigger":"Prolonged immobility or refusal of food/fluid","action":"Assess dehydration, venous thromboembolism risk and aspiration risk urgently"}]'::jsonb,
    '[{"step":"Assess malignant features & dopamine exposure","options":["Afebrile & stable vitals -> consider lorazepam challenge protocol under medical observation while continuing underlying cause workup","Autonomic instability/fever/recent neuroleptic -> treat as medical emergency (malignant catatonia vs NMS); prepare urgent ECT consult"]}]'::jsonb,
    '[{"name":"Serum CK, CBC, electrolytes, RFT, LFT, urine myoglobin","urgency":"stat","rationale":"Screen rhabdomyolysis, dehydration and electrolyte complications"},{"name":"EEG & brain MRI (when first presentation / atypical)","urgency":"urgent","rationale":"Exclude non-convulsive status epilepticus, structural lesions and autoimmune encephalitis"}]'::jsonb,
    '[{"phase":"Immediate medical precautions","option":"Avoid starting typical/high-potency neuroleptics in undifferentiated catatonia (risk of precipitating NMS); address hydration and thromboprophylaxis"},{"phase":"Definitive specialist planning","option":"Coordinate senior psychiatrist evaluation for benzodiazepine responsiveness and ECT access"}]'::jsonb,
    array['Vital signs, hydration, urine output and serial catatonia exam', 'Check airway/aspiration safety before any oral intake'],
    array['Emergence of malignant autonomic instability, rising CK, acute kidney injury or respiratory compromise'],
    '[{"code":"6A40","title":"Catatonia associated with another mental disorder"},{"code":"6A41","title":"Catatonia induced by substances or medications"}]'::jsonb,
    '[{"title":"WHO ICD-11 CDDR · Catatonia","publisher":"World Health Organization","licence":"CC BY-ND 3.0 IGO"},{"title":"Maudsley Prescribing Guidelines in Psychiatry","publisher":"Wiley","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'neuroleptic-malignant-syndrome',
    'Neuroleptic malignant syndrome (NMS)',
    'Life-threatening medical emergency triggered by dopamine blockade or dopaminergic withdrawal featuring hyperthermia, lead-pipe rigidity, altered sensorium and dysautonomia.',
    'emergency', 6,
    array['Exposure to dopamine receptor antagonist (or abrupt withdrawal of dopaminergic therapy) followed by rigidity, hyperthermia, autonomic instability or altered consciousness'],
    array['Review ALL recent antipsychotics, antiemetics (metoclopramide, prochlorperazine) or Parkinson drug changes', 'Assess core temperature, BP lability, HR, lead-pipe rigidity, mental status and hydration', 'Distinguish from serotonin syndrome (hyperreflexia/clonus vs lead-pipe rigidity), malignant catatonia, sepsis and heatstroke'],
    '[{"trigger":"Hyperthermia >= 38.5C, severe lead-pipe rigidity, labile BP, tachycardia or elevated CK","action":"CRITICAL MEDICAL EMERGENCY: STOP all dopamine antagonists immediately, transfer to ICU/ED, aggressive IV cooling/hydration and serial renal/CK monitoring"}]'::jsonb,
    '[{"step":"Differentiate toxidrome","options":["Lead-pipe rigidity + bradyreflexia + dopamine antagonist -> manage as suspected NMS","Clonus + hyperreflexia + serotonergic exposure -> activate Serotonin Syndrome pathway"]}]'::jsonb,
    '[{"name":"Serum creatine kinase (CK), CBC, electrolytes (K+), RFT, LFT, ABG, lactate, urine myoglobin","urgency":"stat","rationale":"Confirm muscle injury, hyperkalaemia, acute kidney injury and metabolic acidosis"},{"name":"Blood/urine cultures, CXR, neuroimaging/LP as indicated","urgency":"stat","rationale":"NMS is a diagnosis of exclusion — rule out CNS infection and sepsis concurrently"}]'::jsonb,
    '[{"phase":"Resuscitation & offending agent cessation","option":"Hold all antipsychotics/dopamine blockers immediately; restart dopaminergic agents if withdrawal-precipitated"},{"phase":"ICU supportive care","option":"Focus on aggressive IV hydration, electrolyte protection, cooling and preventing AKI/DVT; specialist consideration of bromocriptine/dantrolene/benzodiazepines in ICU"}]'::jsonb,
    array['Continuous cardiac telemetry, core temperature, hourly urine output, serial CK and serum potassium', 'Observe >= 2 weeks drug-free recovery window before any carefully debated specialist re-challenge'],
    array['Acute kidney injury, hyperkalaemia, DIC, aspiration pneumonia or refractory hyperthermia'],
    '[{"code":"EH78","title":"Neuroleptic malignant syndrome (check WHO release hierarchy)"}]'::jsonb,
    '[{"title":"Maudsley Prescribing Guidelines · Neuroleptic Malignant Syndrome","publisher":"Wiley","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'serotonin-syndrome',
    'Serotonin syndrome',
    'Rapid-onset potentially fatal serotonergic toxicity featuring neuromuscular hyperactivity (clonus/hyperreflexia), autonomic instability and altered mental status.',
    'emergency', 6,
    array['Exposure to or dose increase/interaction among serotonergic agents (SSRIs, SNRIs, MAOIs, linezolid, tramadol, triptans, lithium) with neuromuscular/autonomic signs'],
    array['Apply deterministic Hunter Serotonin Toxicity Criteria (spontaneous clonus, inducible/ocular clonus, tremor + hyperreflexia, hypertonia + fever)', 'Obtain exact medication/OTC/herbal timeline (St John wort, dextromethorphan, methylene blue, linezolid)', 'Differentiate from NMS and anticholinergic toxicity (note diaphoresis & hyperactive bowel sounds vs dry flushed skin)'],
    '[{"trigger":"Temperature > 38.5C, sustained/ocular clonus, chest-wall rigidity or progressive delirium","action":"CRITICAL EMERGENCY: Discontinue ALL serotonergic agents, transfer to ICU/ED, rapid external cooling, airway preparedness and IV benzodiazepines under medical control"}]'::jsonb,
    '[{"step":"Grade severity via Hunter criteria","options":["Mild tremor/hyperreflexia with normal vitals -> stop serotonergic drugs, hydrate, observe >= 6–24h","Moderate-severe clonus, hyperthermia or agitation -> immediate ED/ICU resuscitation, cooling and specialist cyproheptadine review"]}]'::jsonb,
    '[{"name":"Electrolytes, RFT, LFT, CK, coagulation profile, ECG","urgency":"stat","rationale":"Screen rhabdomyolysis, renal injury, metabolic acidosis and QT/arrhythmias"},{"name":"Toxicology screen / paracetamol / salicylate levels if overdose suspected","urgency":"stat","rationale":"Identify co-ingestions in intentional overdose"}]'::jsonb,
    '[{"phase":"Cessation & supportive care","option":"Cease all serotonergic agents immediately; control agitation medically (avoid physical restraint exacerbating isometric hyperthermia)"},{"phase":"Antidote specialist consideration","option":"Senior emergency/psychiatry evaluation of oral/NG cyproheptadine alongside ICU cooling if moderate-severe"}]'::jsonb,
    array['Continuous temperature, BP, heart rate, neuromuscular clonus checks and urine output'],
    array['Respiratory muscle rigidity requiring intubation, hyperthermia > 40C, rhabdomyolysis or DIC'],
    '[{"code":"NE61","title":"Adverse effects of antidepressants / serotonergic drugs (verify WHO postcoordination)"}]'::jsonb,
    '[{"title":"Hunter Serotonin Toxicity Criteria · Dunkley et al.","publisher":"QJM / Clinical Toxicology Reference","licence":"Verify publisher terms"}]'::jsonb
  ),
  (
    'lithium-toxicity',
    'Lithium toxicity',
    'Acute, acute-on-chronic or chronic lithium toxicity triage focusing on neurotoxicity, ECG/renal preservation and urgent haemodialysis criteria.',
    'emergency', 6,
    array['Lithium exposure with GI symptoms, coarse tremor, ataxia, dysarthria, myoclonus, confusion, seizures or supratherapeutic serum lithium level'],
    array['Distinguish acute vs acute-on-chronic vs chronic toxicity (chronic toxicity causes severe neurotoxicity at lower serum levels!)', 'Assess triggers: dehydration, GI loss, NSAIDs, ACEi/ARBs, thiazide diuretics or renal decline', 'Check cerebellar/neurological signs (coarse tremor, nystagmus, ataxia, altered sensorium) — clinical signs supersede serum level alone'],
    '[{"trigger":"Altered consciousness, seizures, ataxia/myoclonus, arrhythmia or rising serum lithium with impaired RFT","action":"CRITICAL EMERGENCY: Hold lithium and precipitating drugs immediately, urgent IV normal saline rehydration (if no volume overload), emergency nephrology consult for haemodialysis evaluation"}]'::jsonb,
    '[{"step":"Assess chronicity, neuro signs & EXTRIP criteria","options":["Mild GI/tremor with preserved RFT -> hold lithium, hydrate, check serial levels q4–6h until falling","Neurotoxicity (confusion, ataxia, seizures), severe renal impairment or severe supratherapeutic level -> urgent medical/ICU & nephrology haemodialysis consultation"]}]'::jsonb,
    '[{"name":"Stat serum lithium level, electrolytes (Na+, K+), BUN/creatinine (eGFR), TSH/Ca","urgency":"stat","rationale":"Quantify renal clearance and sodium/water contributors; ensure tube does NOT contain lithium-heparin!"},{"name":"12-lead ECG & continuous cardiac telemetry","urgency":"stat","rationale":"Detect T-wave flattening, sinus node dysfunction or conduction block"}]'::jsonb,
    '[{"phase":"Stop lithium & correct sodium/volume","option":"Discontinue lithium, NSAIDs, diuretics and ACEi/ARBs; restore intravascular volume cautiously with 0.9% NaCl (avoid forced diuresis)"},{"phase":"Prevent false lab & rebound","option":"Never use lithium-heparin blood tubes; re-check lithium levels post-dialysis for intracellular redistribution rebound"}]'::jsonb,
    array['Serial serum lithium levels every 4–6 hours until clearly declining in therapeutic range', 'Hourly urine output, serum sodium and daily neurological examination (watch for SILENT cerebellar sequelae)'],
    array['Decreasing GCS, seizures, refractory oliguria, cardiac conduction block or persistent neurotoxicity'],
    '[{"code":"NE60","title":"Harmful effects of lithium (verify WHO postcoordination)"}]'::jsonb,
    '[{"title":"EXTRIP Workgroup Recommendations · Extracorporeal Treatment for Lithium Poisoning","publisher":"Clinical Journal of the American Society of Nephrology","licence":"Verify publisher terms"},{"title":"Maudsley Prescribing Guidelines · Lithium Monitoring & Toxicity","publisher":"Wiley","licence":"Verify publisher terms"}]'::jsonb
  )
) as v(
  slug, title, summary, severity_tier, review_interval_months,
  entry_criteria, initial_assessment, red_flags, decision_branches,
  investigations, management_options, monitoring, escalation_criteria,
  linked_icd_entities, references_meta
)
where s.slug = 'psychiatry'
on conflict (slug) do nothing;

insert into public.pathway_reviews (pathway_id, version, from_status, to_status, note)
select id, current_version, 'new', 'submitted', 'Initial M3 specialist structure awaiting MFA editorial sign-off'
from public.clinical_pathways
on conflict do nothing;
