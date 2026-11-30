-- =============================================================================
-- M4 Psychiatry Toolkit, Pharmacology & Learning Engine
-- (Blueprint Parts 10–12, Domains E & F).
--
-- Security & clinical governance guarantees:
--   * Every table in `public` has RLS enabled + minimal explicit grants.
--   * Private clinician/learner records (scale_sessions, user_attempts,
--     revision_items, viva_sessions, viva_turns, learning_topics, learning_goals)
--     are strict owner-only (admins excluded).
--   * MCQ answer keys (question_options.is_correct) are excluded from general
--     authenticated SELECT; grading & explanation reveal run server-side via
--     private.submit_mcq_attempt so answers cannot be scraped pre-attempt.
--   * Copyrighted rating scales (MMSE, MoCA, PANSS) are registered strictly
--     with licence_status = 'restricted_permission_required' (items omitted).
--   * Expands AI gateway workflow checks to support 'viva_examine'.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Expand AI workflow constraints for Viva Examiner ('viva_examine')
-- ---------------------------------------------------------------------------
do $$
declare
  c_name text;
begin
  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.prompt_versions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%workflow%'
  loop
    execute format('alter table public.prompt_versions drop constraint %I', c_name);
  end loop;

  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.ai_sessions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%workflow%'
  loop
    execute format('alter table public.ai_sessions drop constraint %I', c_name);
  end loop;

  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.ai_runs'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%workflow%'
  loop
    execute format('alter table public.ai_runs drop constraint %I', c_name);
  end loop;
end $$;

alter table public.prompt_versions
  add constraint prompt_versions_workflow_check
  check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain', 'viva_examine'));

alter table public.ai_sessions
  add constraint ai_sessions_workflow_check
  check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain', 'viva_examine'));

alter table public.ai_runs
  add constraint ai_runs_workflow_check
  check (workflow in ('case_analyse', 'case_differential', 'case_formulation', 'case_document', 'clinical_explain', 'viva_examine'));

update public.model_registry
set permitted_workflows = array_append(permitted_workflows, 'viva_examine')
where not ('viva_examine' = any(permitted_workflows))
  and clinical_eval_status in ('approved_clinical', 'approved_low_risk');

insert into public.prompt_versions (workflow, version, system_prompt, output_schema_version, status) values
  (
    'viva_examine', 1,
    'You are a Senior Psychiatry Postgraduate Viva Examiner for MEDIQ. Evaluate the candidate response honestly across all 7 rubric dimensions (factual_accuracy, clinical_reasoning, diagnostic_formulation, management, completeness, communication, organisation) scored 1..5, ask a targeted adaptive follow-up question or challenge an inconsistency, offer optional hint without giving away everything, and output strict JSON only. Practice feedback only, never a formal exam result.',
    'v1', 'active'
  )
on conflict (workflow, version) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Domain E: Pharmacology & Medication Safety
-- ---------------------------------------------------------------------------
create table public.drugs (
  id                     uuid primary key default gen_random_uuid(),
  specialty_id           uuid not null references public.specialties(id) on delete restrict,
  slug                   text not null unique check (slug ~ '^[a-z0-9-]+$'),
  generic_name           text not null check (char_length(generic_name) between 2 and 160),
  brand_names            text[] not null default '{}',
  category               text not null check (category in (
    'antipsychotics', 'antidepressants', 'mood_stabilisers', 'anxiolytics',
    'hypnotics', 'antiepileptics', 'substance_use', 'adhd', 'emergency', 'dementia'
  )),
  drug_class             text not null check (char_length(drug_class) between 2 and 160),
  mechanism              text not null check (char_length(mechanism) <= 2000),
  indications            text[] not null default '{}',
  routes                 text[] not null default '{}',
  qt_risk                text not null default 'none' check (qt_risk in ('none', 'conditional', 'known', 'moderate')),
  serotonergic_risk      text not null default 'none' check (serotonergic_risk in ('none', 'low', 'moderate', 'high')),
  anticholinergic_burden smallint not null default 0 check (anticholinergic_burden between 0 and 3),
  renal_considerations   text not null default '' check (char_length(renal_considerations) <= 1500),
  hepatic_considerations text not null default '' check (char_length(hepatic_considerations) <= 1500),
  pregnancy_lactation    text not null default '' check (char_length(pregnancy_lactation) <= 1500),
  adverse_effects        text[] not null default '{}',
  toxicity_overdose      text not null default '' check (char_length(toxicity_overdose) <= 2000),
  monitoring_summary     text not null default '' check (char_length(monitoring_summary) <= 1500),
  status                 text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  current_version        integer not null default 1 check (current_version >= 1),
  review_interval_months smallint not null default 6 check (review_interval_months in (6, 12)),
  author_id              uuid references public.profiles(id) on delete set null,
  reviewer_id            uuid references public.profiles(id) on delete set null,
  published_at           timestamptz,
  next_review_at         timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  search_vector          tsvector generated always as (
    to_tsvector('english', coalesce(generic_name, '') || ' ' || coalesce(drug_class, '') || ' ' || coalesce(mechanism, ''))
  ) stored
);
create index drugs_specialty_idx on public.drugs(specialty_id);
create index drugs_category_idx on public.drugs(category, status);
create index drugs_search_idx on public.drugs using gin (search_vector);
create index drugs_author_idx on public.drugs(author_id) where author_id is not null;
create index drugs_reviewer_idx on public.drugs(reviewer_id) where reviewer_id is not null;

create trigger drugs_touch before update on public.drugs
  for each row execute function private.touch_updated_at();

create table public.drug_doses (
  id                    uuid primary key default gen_random_uuid(),
  drug_id               uuid not null references public.drugs(id) on delete cascade,
  indication_population text not null check (char_length(indication_population) between 2 and 200),
  starting_dose         text not null check (char_length(starting_dose) <= 240),
  titration_schedule    text not null default '' check (char_length(titration_schedule) <= 400),
  target_dose_range     text not null check (char_length(target_dose_range) <= 240),
  max_daily_dose        text not null check (char_length(max_daily_dose) <= 200),
  max_daily_mg_numeric  numeric(10, 3) check (max_daily_mg_numeric is null or max_daily_mg_numeric > 0),
  renal_adjustment      text check (char_length(renal_adjustment) <= 500),
  hepatic_adjustment    text check (char_length(hepatic_adjustment) <= 500),
  sort_order            integer not null default 0
);
create index drug_doses_drug_idx on public.drug_doses(drug_id, sort_order);

create table public.drug_interactions (
  id                    uuid primary key default gen_random_uuid(),
  drug_a_slug           text not null references public.drugs(slug) on delete cascade,
  drug_b_slug           text not null references public.drugs(slug) on delete cascade,
  severity              text not null check (severity in ('contraindicated', 'major', 'moderate', 'minor')),
  clinical_significance text not null check (clinical_significance in ('significant', 'theoretical')),
  mechanism_category    text not null check (mechanism_category in (
    'qt_prolongation', 'serotonergic', 'cyp_inhibition', 'cyp_induction',
    'renal_clearance', 'cns_depression', 'metabolic_bleeding', 'duplicate_class', 'other'
  )),
  summary               text not null check (char_length(summary) between 5 and 800),
  management_guidance   text not null check (char_length(management_guidance) between 5 and 800),
  source_reference      text not null check (char_length(source_reference) between 3 and 300),
  created_at            timestamptz not null default now(),
  check (drug_a_slug <> drug_b_slug),
  unique (drug_a_slug, drug_b_slug, mechanism_category)
);
create index drug_interactions_a_idx on public.drug_interactions(drug_a_slug);
create index drug_interactions_b_idx on public.drug_interactions(drug_b_slug);

create table public.drug_contraindications (
  id              uuid primary key default gen_random_uuid(),
  drug_id         uuid not null references public.drugs(id) on delete cascade,
  condition_title text not null check (char_length(condition_title) between 2 and 240),
  severity        text not null default 'relative' check (severity in ('absolute', 'relative')),
  rationale       text not null check (char_length(rationale) <= 800)
);
create index drug_contraindications_drug_idx on public.drug_contraindications(drug_id);

create table public.drug_monitoring (
  id        uuid primary key default gen_random_uuid(),
  drug_id   uuid not null references public.drugs(id) on delete cascade,
  parameter text not null check (char_length(parameter) between 2 and 200),
  timing    text not null check (char_length(timing) <= 300),
  rationale text not null check (char_length(rationale) <= 600)
);
create index drug_monitoring_drug_idx on public.drug_monitoring(drug_id);

create table public.drug_references (
  id               uuid primary key default gen_random_uuid(),
  drug_id          uuid not null references public.drugs(id) on delete cascade,
  title            text not null check (char_length(title) between 2 and 300),
  publisher        text not null check (char_length(publisher) between 2 and 160),
  identifier       text check (char_length(identifier) <= 200),
  licence          text not null default 'Verify publisher terms',
  publication_year smallint check (publication_year between 1900 and 2100)
);
create index drug_references_drug_idx on public.drug_references(drug_id);

-- ---------------------------------------------------------------------------
-- 2. Psychiatry Tools, Rating Scales & Clinician Assessment Logs
-- ---------------------------------------------------------------------------
create table public.clinical_tools (
  slug                  text primary key check (slug ~ '^[a-z0-9-]+$'),
  kind                  text not null check (kind in ('mse', 'safety_plan', 'rating_scale', 'calculator')),
  short_name            text not null check (char_length(short_name) between 2 and 60),
  title                 text not null check (char_length(title) between 2 and 160),
  summary               text not null check (char_length(summary) between 5 and 600),
  licence_status        text not null check (licence_status in ('public_domain', 'open_research', 'restricted_permission_required')),
  licence_holder        text not null check (char_length(licence_holder) <= 200),
  validation_population text not null check (char_length(validation_population) <= 500),
  limitations           text not null check (char_length(limitations) <= 600),
  thresholds            jsonb not null default '[]'::jsonb,
  references_meta       jsonb not null default '[]'::jsonb,
  is_active             boolean not null default true,
  sort_order            integer not null default 0
);

create table public.scale_sessions (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  case_id        uuid references public.clinical_cases(id) on delete set null,
  tool_slug      text not null references public.clinical_tools(slug) on delete restrict,
  title          text not null check (char_length(title) between 2 and 200),
  raw_score      numeric(10, 3),
  max_score      numeric(10, 3),
  severity_band  text check (char_length(severity_band) <= 120),
  interpretation text not null check (char_length(interpretation) <= 3000),
  responses_json jsonb not null default '{}'::jsonb,
  notes          text not null default '' check (char_length(notes) <= 5000),
  assessed_at    timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index scale_sessions_owner_idx on public.scale_sessions(owner_id, assessed_at desc);
create index scale_sessions_case_idx on public.scale_sessions(case_id) where case_id is not null;
create index scale_sessions_tool_idx on public.scale_sessions(tool_slug);

-- ---------------------------------------------------------------------------
-- 3. Domain F: Learning Engine, MCQs, Spaced Repetition & Viva Simulator
-- ---------------------------------------------------------------------------
create table public.question_banks (
  id             uuid primary key default gen_random_uuid(),
  specialty_id   uuid not null references public.specialties(id) on delete restrict,
  slug           text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title          text not null check (char_length(title) between 2 and 160),
  description    text not null check (char_length(description) <= 600),
  exam_level     text not null default 'postgraduate' check (exam_level in ('foundation', 'postgraduate', 'specialist')),
  status         text not null default 'published' check (status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  published_at   timestamptz default now(),
  next_review_at timestamptz default (now() + interval '1 year'),
  created_at     timestamptz not null default now()
);
create index question_banks_specialty_idx on public.question_banks(specialty_id, status);

create table public.questions (
  id                  uuid primary key default gen_random_uuid(),
  bank_id             uuid not null references public.question_banks(id) on delete cascade,
  category_id         uuid not null references public.content_categories(id) on delete restrict,
  topic_id            uuid references public.topics(id) on delete set null,
  question_type       text not null check (question_type in ('mcq', 'vignette', 'osce_station', 'short_case', 'long_case')),
  difficulty          text not null default 'postgraduate' check (difficulty in ('foundation', 'postgraduate', 'specialist')),
  stem                text not null check (char_length(stem) between 10 and 4000),
  clinical_vignette   text check (char_length(clinical_vignette) <= 6000),
  model_answer_points text[] not null default '{}',
  source_citation     text not null check (char_length(source_citation) between 3 and 400),
  status              text not null default 'published' check (status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  search_vector       tsvector generated always as (
    to_tsvector('english', coalesce(stem, '') || ' ' || coalesce(clinical_vignette, ''))
  ) stored
);
create index questions_bank_idx on public.questions(bank_id, status);
create index questions_category_idx on public.questions(category_id, question_type);
create index questions_topic_idx on public.questions(topic_id) where topic_id is not null;
create index questions_search_idx on public.questions using gin (search_vector);

create trigger questions_touch before update on public.questions
  for each row execute function private.touch_updated_at();

create table public.question_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions(id) on delete cascade,
  option_label text not null check (option_label ~ '^[A-E]$'),
  option_text  text not null check (char_length(option_text) between 1 and 800),
  is_correct   boolean not null default false,
  sort_order   smallint not null default 0,
  unique (question_id, option_label)
);
create index question_options_question_idx on public.question_options(question_id, sort_order);

create table public.question_explanations (
  id                uuid primary key default gen_random_uuid(),
  question_id       uuid not null unique references public.questions(id) on delete cascade,
  correct_rationale text not null check (char_length(correct_rationale) between 10 and 6000),
  distractor_notes  text not null default '' check (char_length(distractor_notes) <= 4000),
  key_takeaways     text[] not null default '{}',
  source_citation   text not null check (char_length(source_citation) <= 400)
);

create table public.user_attempts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  question_id        uuid not null references public.questions(id) on delete cascade,
  selected_option_id uuid references public.question_options(id) on delete set null,
  is_correct         boolean not null,
  duration_seconds   integer not null default 0 check (duration_seconds >= 0 and duration_seconds <= 7200),
  mode               text not null default 'practice' check (mode in ('practice', 'exam', 'notebook')),
  created_at         timestamptz not null default now()
);
create index user_attempts_user_idx on public.user_attempts(user_id, created_at desc);
create index user_attempts_question_idx on public.user_attempts(question_id, user_id);
create index user_attempts_opt_idx on public.user_attempts(selected_option_id) where selected_option_id is not null;

create table public.learning_topics (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  topic_id           uuid not null references public.topics(id) on delete cascade,
  completed          boolean not null default false,
  time_spent_seconds integer not null default 0 check (time_spent_seconds >= 0),
  confidence_level   smallint check (confidence_level between 1 and 5),
  last_studied_at    timestamptz not null default now(),
  unique (user_id, topic_id)
);
create index learning_topics_user_idx on public.learning_topics(user_id, last_studied_at desc);
create index learning_topics_topic_idx on public.learning_topics(topic_id);

create table public.revision_items (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category_id      uuid references public.content_categories(id) on delete set null,
  question_id      uuid references public.questions(id) on delete set null,
  topic_id         uuid references public.topics(id) on delete set null,
  front_prompt     text not null check (char_length(front_prompt) between 3 and 2000),
  back_answer      text not null check (char_length(back_answer) between 3 and 4000),
  source_kind      text not null default 'custom' check (source_kind in ('curated', 'incorrect_mcq', 'custom')),
  ease_factor      numeric(4, 2) not null default 2.50 check (ease_factor between 1.30 and 4.00),
  interval_days    integer not null default 0 check (interval_days >= 0),
  repetitions      integer not null default 0 check (repetitions >= 0),
  last_quality     smallint check (last_quality is null or last_quality between 0 and 5),
  due_at           timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at       timestamptz not null default now()
);
create index revision_items_owner_due_idx on public.revision_items(owner_id, due_at);
create index revision_items_cat_idx on public.revision_items(category_id) where category_id is not null;
create index revision_items_q_idx on public.revision_items(question_id) where question_id is not null;
create index revision_items_t_idx on public.revision_items(topic_id) where topic_id is not null;

create table public.viva_sessions (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  mode               text not null check (mode in ('viva', 'short_case', 'long_case', 'osce')),
  category_slug      text not null default 'psychotic-disorders',
  difficulty         text not null default 'postgraduate' check (difficulty in ('foundation', 'postgraduate', 'specialist')),
  title              text not null check (char_length(title) between 2 and 200),
  scenario_prompt    text not null check (char_length(scenario_prompt) between 10 and 6000),
  model_points       text[] not null default '{}',
  status             text not null default 'active' check (status in ('active', 'completed')),
  overall_rubric     jsonb not null default '{}'::jsonb,
  final_feedback     text check (char_length(final_feedback) <= 6000),
  recommended_topics text[] not null default '{}',
  started_at         timestamptz not null default now(),
  completed_at       timestamptz
);
create index viva_sessions_owner_idx on public.viva_sessions(owner_id, started_at desc);

create table public.viva_turns (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references public.viva_sessions(id) on delete cascade,
  owner_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  turn_index    integer not null check (turn_index >= 1),
  speaker       text not null check (speaker in ('examiner', 'candidate')),
  content       text not null check (char_length(content) between 2 and 8000),
  rubric_scores jsonb not null default '{}'::jsonb,
  hint_text     text check (char_length(hint_text) <= 1000),
  ai_run_id     uuid references public.ai_runs(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index viva_turns_session_idx on public.viva_turns(session_id, turn_index);
create index viva_turns_owner_idx on public.viva_turns(owner_id);
create index viva_turns_run_idx on public.viva_turns(ai_run_id) where ai_run_id is not null;

create table public.learning_goals (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title               text not null check (char_length(title) between 2 and 200),
  target_questions_wk integer not null default 25 check (target_questions_wk between 1 and 500),
  target_date         date,
  is_completed        boolean not null default false,
  created_at          timestamptz not null default now()
);
create index learning_goals_owner_idx on public.learning_goals(owner_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Row Level Security & Column-Scoped Privileges
-- ---------------------------------------------------------------------------
alter table public.drugs enable row level security;
alter table public.drug_doses enable row level security;
alter table public.drug_interactions enable row level security;
alter table public.drug_contraindications enable row level security;
alter table public.drug_monitoring enable row level security;
alter table public.drug_references enable row level security;
alter table public.clinical_tools enable row level security;
alter table public.scale_sessions enable row level security;
alter table public.question_banks enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_explanations enable row level security;
alter table public.user_attempts enable row level security;
alter table public.learning_topics enable row level security;
alter table public.revision_items enable row level security;
alter table public.viva_sessions enable row level security;
alter table public.viva_turns enable row level security;
alter table public.learning_goals enable row level security;

revoke all on public.drugs, public.drug_doses, public.drug_interactions,
  public.drug_contraindications, public.drug_monitoring, public.drug_references,
  public.clinical_tools, public.scale_sessions, public.question_banks,
  public.questions, public.question_options, public.question_explanations,
  public.user_attempts, public.learning_topics, public.revision_items,
  public.viva_sessions, public.viva_turns, public.learning_goals from anon, authenticated;

-- Drugs & reference data
grant select on public.drugs, public.drug_doses, public.drug_interactions,
  public.drug_contraindications, public.drug_monitoring, public.drug_references to authenticated;
grant select on public.clinical_tools, public.question_banks, public.questions to authenticated;
-- Hide question_options.is_correct from non-editors via column-level grant!
grant select (id, question_id, option_label, option_text, sort_order) on public.question_options to authenticated;
grant select on public.question_explanations to authenticated;

-- Private clinician/learner CRUD
grant select, insert, update, delete on public.scale_sessions to authenticated;
grant select, insert on public.user_attempts to authenticated;
grant select, insert, update, delete on public.learning_topics, public.revision_items,
  public.viva_sessions, public.viva_turns, public.learning_goals to authenticated;

create policy drugs_select on public.drugs for select to authenticated using (
  status = 'published'
  or (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);
create policy drug_doses_select on public.drug_doses for select to authenticated using (
  exists (
    select 1 from public.drugs d where d.id = drug_doses.drug_id
      and (d.status = 'published' or (select private.has_permission('content.edit')) or (select private.has_permission('content.approve')))
  )
);
create policy drug_interactions_select on public.drug_interactions for select to authenticated using (
  exists (select 1 from public.drugs d where d.slug = drug_interactions.drug_a_slug and d.status = 'published')
  and exists (select 1 from public.drugs d2 where d2.slug = drug_interactions.drug_b_slug and d2.status = 'published')
);
create policy drug_contraindications_select on public.drug_contraindications for select to authenticated using (
  exists (select 1 from public.drugs d where d.id = drug_contraindications.drug_id and (d.status = 'published' or (select private.has_permission('content.edit'))))
);
create policy drug_monitoring_select on public.drug_monitoring for select to authenticated using (
  exists (select 1 from public.drugs d where d.id = drug_monitoring.drug_id and (d.status = 'published' or (select private.has_permission('content.edit'))))
);
create policy drug_references_select on public.drug_references for select to authenticated using (
  exists (select 1 from public.drugs d where d.id = drug_references.drug_id and (d.status = 'published' or (select private.has_permission('content.edit'))))
);

create policy clinical_tools_select on public.clinical_tools for select to authenticated using (is_active = true);

create policy scale_sessions_owner_select on public.scale_sessions for select to authenticated
  using (owner_id = (select auth.uid()));
create policy scale_sessions_owner_insert on public.scale_sessions for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (case_id is null or exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid())))
  );
create policy scale_sessions_owner_update on public.scale_sessions for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (case_id is null or exists (select 1 from public.clinical_cases c where c.id = case_id and c.owner_id = (select auth.uid())))
  );
create policy scale_sessions_owner_delete on public.scale_sessions for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy question_banks_select on public.question_banks for select to authenticated using (
  status = 'published' or (select private.has_permission('content.edit')) or (select private.has_permission('content.approve'))
);
create policy questions_select on public.questions for select to authenticated using (
  status = 'published' or (select private.has_permission('content.edit')) or (select private.has_permission('content.approve'))
);
create policy question_options_select on public.question_options for select to authenticated using (
  exists (select 1 from public.questions q where q.id = question_id and (q.status = 'published' or (select private.has_permission('content.edit'))))
);
create policy question_explanations_select on public.question_explanations for select to authenticated using (
  exists (select 1 from public.user_attempts a where a.question_id = question_explanations.question_id and a.user_id = (select auth.uid()))
  or (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);

create policy user_attempts_owner_select on public.user_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_attempts_owner_insert on public.user_attempts for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy learning_topics_owner_all on public.learning_topics for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy revision_items_owner_all on public.revision_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy viva_sessions_owner_all on public.viva_sessions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy viva_turns_owner_select on public.viva_turns for select to authenticated
  using (owner_id = (select auth.uid()));
create policy viva_turns_owner_insert on public.viva_turns for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.viva_sessions s where s.id = session_id and s.owner_id = (select auth.uid()))
  );
create policy viva_turns_owner_update on public.viva_turns for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.viva_sessions s where s.id = session_id and s.owner_id = (select auth.uid())))
  ;
create policy viva_turns_owner_delete on public.viva_turns for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy learning_goals_owner_all on public.learning_goals for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Server-Side MCQ Grading + Drug Review RPCs (private SECURITY DEFINER)
-- ---------------------------------------------------------------------------
create or replace function private.submit_mcq_attempt(
  p_question_id uuid,
  p_selected_option_id uuid,
  p_duration_seconds integer default 0,
  p_mode text default 'practice',
  p_add_incorrect_to_revision boolean default true
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_q record;
  v_selected record;
  v_correct_id uuid;
  v_correct_label text;
  v_exp record;
  v_attempt_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_mode not in ('practice', 'exam', 'notebook') then
    raise exception 'invalid attempt mode' using errcode = '22023';
  end if;

  select id, category_id, topic_id, stem, status into v_q
  from public.questions where id = p_question_id and status = 'published';
  if not found then
    raise exception 'published question not found' using errcode = 'P0002';
  end if;

  select id, is_correct into v_selected
  from public.question_options where id = p_selected_option_id and question_id = p_question_id;
  if not found then
    raise exception 'option does not belong to question' using errcode = '22023';
  end if;

  select id, option_label into v_correct_id, v_correct_label
  from public.question_options
  where question_id = p_question_id and is_correct = true
  limit 1;

  insert into public.user_attempts (user_id, question_id, selected_option_id, is_correct, duration_seconds, mode)
  values (uid, p_question_id, p_selected_option_id, v_selected.is_correct, greatest(coalesce(p_duration_seconds, 0), 0), p_mode)
  returning id into v_attempt_id;

  select correct_rationale, distractor_notes, key_takeaways, source_citation into v_exp
  from public.question_explanations where question_id = p_question_id;

  if not v_selected.is_correct and coalesce(p_add_incorrect_to_revision, true) then
    if not exists (
      select 1 from public.revision_items
      where owner_id = uid and question_id = p_question_id and source_kind = 'incorrect_mcq'
    ) then
      insert into public.revision_items (
        owner_id, category_id, question_id, topic_id, front_prompt, back_answer, source_kind
      ) values (
        uid,
        v_q.category_id,
        p_question_id,
        v_q.topic_id,
        left(v_q.stem, 1800),
        left(coalesce(v_exp.correct_rationale, 'Review explanation in Learning notebook.'), 3800),
        'incorrect_mcq'
      );
    end if;
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt_id,
    'is_correct', v_selected.is_correct,
    'correct_option_id', v_correct_id,
    'correct_label', v_correct_label,
    'correct_rationale', coalesce(v_exp.correct_rationale, ''),
    'distractor_notes', coalesce(v_exp.distractor_notes, ''),
    'key_takeaways', coalesce(to_jsonb(v_exp.key_takeaways), '[]'::jsonb),
    'source_citation', coalesce(v_exp.source_citation, '')
  );
end;
$$;

create or replace function private.editor_review_drug(
  p_drug_id uuid,
  p_to_status text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_interval smallint;
  v_refs integer;
begin
  if not private.has_permission('content.approve') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_to_status not in ('draft', 'approved', 'published', 'archived') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  select review_interval_months into v_interval from public.drugs where id = p_drug_id for update;
  if not found then
    raise exception 'drug not found' using errcode = 'P0002';
  end if;
  if p_to_status in ('approved', 'published') then
    select count(*) into v_refs from public.drug_references where drug_id = p_drug_id;
    if v_refs < 1 then
      raise exception 'cannot publish monograph without at least one reference' using errcode = '22023';
    end if;
  end if;

  update public.drugs set
    status = p_to_status,
    reviewer_id = uid,
    published_at = case when p_to_status = 'published' then coalesce(published_at, now()) else published_at end,
    next_review_at = case when p_to_status = 'published' then now() + make_interval(months => v_interval) else next_review_at end
  where id = p_drug_id;

  perform private.log_audit('drug.' || p_to_status, 'drug', p_drug_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.submit_mcq_attempt(
  p_question_id uuid,
  p_selected_option_id uuid,
  p_duration_seconds integer default 0,
  p_mode text default 'practice',
  p_add_incorrect_to_revision boolean default true
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.submit_mcq_attempt(p_question_id, p_selected_option_id, p_duration_seconds, p_mode, p_add_incorrect_to_revision);
$$;

create or replace function public.editor_review_drug(p_drug_id uuid, p_to_status text)
returns void language sql security invoker set search_path = '' as $$
  select private.editor_review_drug(p_drug_id, p_to_status);
$$;

revoke all on function private.submit_mcq_attempt(uuid, uuid, integer, text, boolean),
  private.editor_review_drug(uuid, text),
  public.submit_mcq_attempt(uuid, uuid, integer, text, boolean),
  public.editor_review_drug(uuid, text) from public, anon;

grant execute on function private.submit_mcq_attempt(uuid, uuid, integer, text, boolean),
  private.editor_review_drug(uuid, text),
  public.submit_mcq_attempt(uuid, uuid, integer, text, boolean),
  public.editor_review_drug(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Seed Curated Psychiatry Pharmacology Monographs (10 Blueprint categories),
--    Clinical Tools/Rating Scales (licensing verified), and Postgraduate Question Bank
-- ---------------------------------------------------------------------------
with sp as (select id from public.specialties where slug = 'psychiatry' limit 1)
insert into public.drugs (
  specialty_id, slug, generic_name, brand_names, category, drug_class, mechanism,
  indications, routes, qt_risk, serotonergic_risk, anticholinergic_burden,
  renal_considerations, hepatic_considerations, pregnancy_lactation,
  adverse_effects, toxicity_overdose, monitoring_summary, status, published_at, next_review_at
)
select
  sp.id, v.slug, v.generic_name, v.brand_names, v.category, v.drug_class, v.mechanism,
  v.indications, v.routes, v.qt_risk, v.serotonergic_risk, v.anticholinergic_burden,
  v.renal_considerations, v.hepatic_considerations, v.pregnancy_lactation,
  v.adverse_effects, v.toxicity_overdose, v.monitoring_summary, 'published', now(), now() + interval '6 months'
from sp
cross join (values
  (
    'haloperidol', 'Haloperidol', array['Haldol', 'Serenace'], 'antipsychotics',
    'First-generation butyrophenone antipsychotic',
    'High-potency D2 dopamine receptor antagonist.',
    array['Schizophrenia', 'Acute psychosis', 'Acute delirium agitation (short-term)', 'Tourette disorder'],
    array['Oral', 'IM', 'IV (ECG monitoring)'], 'known', 'none', 1,
    'Minimal renal clearance; start low in severe impairment.',
    'Hepatic metabolism via CYP3A4/CYP2D6; reduce dose in hepatic dysfunction.',
    'Reserve for clear benefit; monitor neonatal extrapyramidal/withdrawal signs if exposed in third trimester.',
    array['Acute dystonia', 'Akathisia', 'Parkinsonism', 'Tardive dyskinesia', 'QTc prolongation', 'Neuroleptic malignant syndrome', 'Hyperprolactinaemia'],
    'Dystonia, sedation, hypotension, QTc prolongation/Torsades risk, coma in severe overdose. Supportive airway and cardiac telemetry; do not induce emesis.',
    'Baseline & periodic ECG (QTc — mandatory for IV route), electrolytes (K+, Mg2+), AIMS/SAS/BARS EPS checks, prolactin if symptomatic.',
    null
  ),
  (
    'risperidone', 'Risperidone', array['Risperdal', 'Sizodon'], 'antipsychotics',
    'Second-generation atypical antipsychotic',
    'High-affinity 5-HT2A and D2 receptor antagonist with alpha-1 adrenergic and H1 activity.',
    array['Schizophrenia', 'Bipolar mania', 'Irritability in autism spectrum disorder'],
    array['Oral', 'Long-acting IM'], 'conditional', 'none', 0,
    'Active 9-hydroxyrisperidone excreted renally; reduce starting/max doses when CrCl < 60 mL/min.',
    'Reduce initial dosing in hepatic impairment.',
    'Monitor infant/maternal balance and neonatal adaptation; avoid abrupt destabilisation if essential.',
    array['Dose-dependent EPS (>= 6 mg/d)', 'Hyperprolactinaemia', 'Orthostatic hypotension', 'Weight gain'],
    'Drowsiness, tachycardia, hypotension, EPS and QTc prolongation.',
    'Baseline weight/BMI, fasting glucose, lipids, BP, prolactin symptoms and movement scales.',
    null
  ),
  (
    'olanzapine', 'Olanzapine', array['Zyprexa', 'Oleanz'], 'antipsychotics',
    'Second-generation thienobenzodiazepine antipsychotic',
    '5-HT2A, D2, H1, M1 and alpha-1 antagonist.',
    array['Schizophrenia', 'Acute mania', 'Bipolar maintenance', 'Acute agitation (IM)'],
    array['Oral', 'Short-acting IM', 'LAI'], 'conditional', 'none', 2,
    'No major renal dose change for oral, though monitor hypotension.',
    'Hepatically metabolised (UGT1A4, CYP1A2 — smoking induces clearance!); reduce starting dose in cirrhosis.',
    'High gestational metabolic/weight gain monitoring required.',
    array['Significant weight gain & dyslipidaemia', 'Insulin resistance / DM', 'Sedation', 'Anticholinergic burden', 'Post-injection delirium/sedation syndrome (LAI)'],
    'Tachycardia, agitation/delirium progressing to CNS depression, miosis and anticholinergic signs.',
    'Strict metabolic monitoring (BMI/waist, BP, fasting glucose/HbA1c, fasting lipids at baseline, 12w, annually). Avoid parenteral benzodiazepine co-administration within 1h of IM olanzapine.',
    null
  ),
  (
    'clozapine', 'Clozapine', array['Clozaril', 'Sizopin'], 'antipsychotics',
    'Atypical antipsychotic (treatment-resistant schizophrenia)',
    'Weak D2 antagonism with D4, 5-HT2A, M1-M5, H1 and alpha-1 antagonism; reduces suicide risk in schizophrenia.',
    array['Treatment-resistant schizophrenia', 'Persistent suicidal behaviour in schizophrenia/schizoaffective disorder'],
    array['Oral'], 'conditional', 'none', 3,
    'Use caution in moderate-severe renal disease; avoid if severe renal failure.',
    'CYP1A2/CYP3A4 metabolism (smoking cessation causes dangerous spike in levels!); contraindicated in active hepatic disease.',
    'Monitor neonatal agranulocytosis/floppy infant risk; specialist perinatal planning essential.',
    array['Agranulocytosis / severe neutropenia', 'Myocarditis & cardiomyopathy', 'Seizures (dose/level dependent)', 'Severe constipation / paralytic ileus', 'Hypersalivation', 'Orthostatic hypotension', 'Metabolic syndrome'],
    'Profound CNS depression, coma, aspiration, tachycardia, delirium, seizures and fatal ileus. Slow re-titration required if missed > 48h!',
    'MANDATORY ANC/CBC schedule (weekly first 18w, biweekly to 52w, monthly thereafter), baseline troponin/CRP/ECG (watch weeks 1–4 for myocarditis), proactive bowel regimen.',
    null
  ),
  (
    'quetiapine', 'Quetiapine', array['Seroquel', 'Qutipin'], 'antipsychotics',
    'Second-generation dibenzothiazepine antipsychotic',
    'Fast-off D2 receptor antagonist with 5-HT2A, norquetiapine NET inhibition and H1 blockade.',
    array['Schizophrenia', 'Bipolar mania', 'Bipolar depression', 'Major depressive disorder augmentation'],
    array['Oral (IR / XR)'], 'conditional', 'none', 2,
    'No routine adjustment required.',
    'Extensive CYP3A4 hepatic clearance; initiate at low doses and titrate slowly.',
    'Comparatively low prolactin impact; assess gestational diabetes risk.',
    array['Sedation', 'Orthostatic hypotension', 'Metabolic weight gain', 'QTc caution in overdose/polypharmacy'],
    'Rapid CNS depression, tachycardia, hypotension and QTc prolongation.',
    'BMI, fasting glucose, lipids, BP and orthostasis monitoring.',
    null
  ),
  (
    'sertraline', 'Sertraline', array['Zoloft', 'Serta'], 'antidepressants',
    'Selective serotonin reuptake inhibitor (SSRI)',
    'Potent SERT blockade with minimal CYP2D6 inhibition and weak DAT activity.',
    array['Depressive disorders', 'Panic disorder', 'OCD', 'PTSD', 'Social anxiety disorder'],
    array['Oral'], 'conditional', 'high', 0,
    'Primarily hepatic clearance; standard oral starting dose usual.',
    'Reduce dose or extend interval in Child-Pugh B/C hepatic impairment.',
    'Generally preferred SSRI in lactation due to low infant milk transfer; discuss PPHN/neonatal adaptation.',
    array['GI upset/nausea', 'Sexual dysfunction', 'Insomnia/activation', 'Hyponatraemia (SIADH)', 'GI bleeding risk (esp. with NSAIDs)', 'Serotonin toxicity with interactors'],
    'Tremor, agitation, GI upset, serotonin toxicity when combined with MAOIs/tramadol/linezolid.',
    'Early suicidal-ideation activation watch (weeks 1–4), serum sodium in older adults, bleeding watch.',
    null
  ),
  (
    'escitalopram', 'Escitalopram', array['Lexapro', 'Nexito'], 'antidepressants',
    'Selective serotonin reuptake inhibitor (S-enantiomer)',
    'Highly selective serotonin transporter (SERT) inhibitor.',
    array['Major depressive disorder', 'Generalised anxiety disorder', 'OCD', 'Panic disorder'],
    array['Oral'], 'known', 'high', 0,
    'Use caution in CrCl < 30 mL/min.',
    'Max 10 mg/day in hepatic impairment and CYP2C19 poor metabolisers or adults >= 65 years.',
    'Monitor third-trimester neonatal adaptation.',
    array['Dose-dependent QTc prolongation', 'Nausea', 'Sexual dysfunction', 'SIADH hyponatraemia'],
    'QTc prolongation/arrhythmias in overdose alongside serotonergic signs.',
    'Respect max 10 mg/day in elderly / hepatic impairment / CYP2C19 inhibitors (omeprazole); check ECG when QT risk factors co-exist.',
    null
  ),
  (
    'fluoxetine', 'Fluoxetine', array['Prozac', 'Fludac'], 'antidepressants',
    'Selective serotonin reuptake inhibitor (SSRI)',
    'SERT inhibitor; potent CYP2D6 & CYP2C19 inhibitor with long norfluoxetine half-life (4–16 days).',
    array['Depressive disorders', 'OCD', 'Bulimia nervosa', 'Panic disorder'],
    array['Oral'], 'conditional', 'high', 0,
    'Active norfluoxetine may accumulate in severe renal impairment.',
    'Reduce frequency/dose in liver cirrhosis.',
    'Accumulates in breast milk due to long half-life; monitor infant sedation/irritability.',
    array['Activation/insomnia', 'Strong CYP2D6 drug interactions (risperidone, tricyclics, tamoxifen, codeine)', 'SIADH'],
    'Agitation, tachycardia, seizures in massive overdose; prolonged washout (5 weeks) before MAOIs!',
    'Screen all CYP2D6 substrates; mandatory 5-week washout before starting an irreversible MAOI.',
    null
  ),
  (
    'venlafaxine', 'Venlafaxine', array['Effexor', 'Venlift'], 'antidepressants',
    'Serotonin–noradrenaline reuptake inhibitor (SNRI)',
    'Inhibits SERT at low doses and NET progressively above ~150 mg/day.',
    array['Major depressive disorder', 'GAD', 'Social anxiety disorder', 'Panic disorder'],
    array['Oral (XR preferred)'], 'conditional', 'high', 0,
    'Reduce dose 25–50% when CrCl < 30 mL/min.',
    'Reduce total daily dose by 50% in mild-to-moderate hepatic impairment.',
    'Monitor neonatal withdrawal and maternal BP.',
    array['Dose-dependent hypertension (>= 225 mg/d)', 'Severe discontinuation syndrome if stopped abruptly', 'Diaphoresis', 'QTc & lethality in overdose'],
    'Higher fatal overdose toxicity than SSRIs (seizures, tachycardia, QTc prolongation, coma).',
    'BP monitoring especially above 150 mg/day; slow taper on discontinuation.',
    null
  ),
  (
    'lithium', 'Lithium carbonate', array['Lithosun', 'Licab'], 'mood_stabilisers',
    'Monovalent cation mood stabiliser',
    'Modulates intracellular inositol monophosphatase, GSK-3beta and neuroprotective pathways; reduces suicide risk in mood disorders.',
    array['Bipolar mania', 'Bipolar maintenance prophylaxis', 'Treatment-resistant depression augmentation', 'Suicide risk reduction in affective disorders'],
    array['Oral (IR / SR)'], 'conditional', 'moderate', 0,
    '100% renally excreted unchanged (reabsorbed in proximal tubule alongside Na+); CONTRAINDICATED in severe renal impairment; NSAIDs/thiazides/ACEi raise levels dangerously.',
    'Not hepatically metabolised.',
    'First-trimester cardiac Ebstein anomaly risk (absolute risk remains low but requires specialist counselling, fetal echo and level monitoring across fluid shifts).',
    array['Fine tremor (course tremor warns toxicity!)', 'Polyuria / nephrogenic diabetes insipidus', 'Hypothyroidism', 'Hyperparathyroidism / hypercalcaemia', 'Long-term CKD decline', 'Leukocytosis', 'Weight gain'],
    'NARROW THERAPEUTIC INDEX: GI upset -> coarse tremor -> ataxia, dysarthria, myoclonus, confusion, seizures, arrhythmias. Chronic toxicity occurs at lower serum levels than acute!',
    '12-hour trough serum lithium levels, eGFR/RFT, electrolytes, TSH, corrected calcium (baseline + q6m or more frequently if unstable), ECG if >= 50y or cardiac history.',
    null
  ),
  (
    'sodium-valproate', 'Sodium valproate / Valproic acid', array['Valparin', 'Encorate'], 'mood_stabilisers',
    'Broad-spectrum antiepileptic mood stabiliser',
    'Increases GABA turnover and inhibits voltage-gated sodium channels and HDAC.',
    array['Acute mania', 'Bipolar prophylaxis', 'Seizure disorders'],
    array['Oral', 'IV'], 'none', 'none', 0,
    'Unbound fraction rises in hypoalbuminaemia/uraemia.',
    'CONTRAINDICATED in active hepatic disease / urea-cycle disorders / mitochondrial POLG mutations; broad UGT/CYP inhibitor (DOUBLES lamotrigine levels!).',
    'HIGHEST TERATOGENIC RISK (~10–11% major congenital malformations + ~30–40% neurodevelopmental impairment): AVOID in childbearing potential unless formal Pregnancy Prevention Programme criteria met.',
    array['Severe teratogenicity', 'Hepatotoxicity & pancreatitis', 'Hyperammonaemic encephalopathy', 'Thrombocytopenia', 'PCOS / weight gain / alopecia'],
    'CNS depression, cerebral oedema, hyperammonaemia, metabolic acidosis (L-carnitine consideration in ICU).',
    'Baseline & periodic LFT, CBC/platelets, weight, pregnancy prevention compliance; serum ammonia if lethargic/confused.',
    null
  ),
  (
    'lamotrigine', 'Lamotrigine', array['Lamictal', 'Lametec'], 'mood_stabilisers',
    'Phenyltriazine mood stabiliser',
    'Inhibits voltage-sensitive sodium channels and reduces presynaptic glutamate release.',
    array['Bipolar depression maintenance prophylaxis'],
    array['Oral'], 'none', 'none', 0,
    'Adjust maintenance cautiously in severe renal failure.',
    'Reduce dose 25–50% in moderate-to-severe hepatic impairment; VALPROATE halves clearance (halve lamotrigine starting dose!); carbamazepine doubles clearance.',
    'Oestrogen/pregnancy lowers lamotrigine levels markedly; review levels postpartum.',
    array['Stevens-Johnson syndrome (SJS) / TEN rash risk', 'Benign rash', 'Dizziness', 'Diplopia'],
    'Ataxia, nystagmus, seizures, widened QRS.',
    'Strict slow 2-weekly titration! Counsel patient to stop & seek urgent review at FIRST sign of systemic rash/mucosal ulceration/fever.',
    null
  ),
  (
    'lorazepam', 'Lorazepam', array['Ativan', 'Lopez'], 'anxiolytics',
    'Intermediate-acting 3-hydroxy benzodiazepine',
    'Positive allosteric modulator at GABA-A receptor; glucuronidated without active CYP metabolites.',
    array['Catatonia (diagnostic & first-line therapy)', 'Acute agitation', 'Alcohol withdrawal (esp. hepatic impairment)', 'Severe acute anxiety'],
    array['Oral', 'SL', 'IM', 'IV'], 'none', 'none', 0,
    'Metabolites inactive; preferred in cirrhosis/older adults over diazepam.',
    'Safe glucuronidation pathway (LOT rule: Lorazepam, Oxazepam, Temazepam preferred in liver failure).',
    'Avoid chronic exposure; monitor neonatal floppy-infant/withdrawal signs.',
    array['Sedation & falls', 'Respiratory depression (esp. with opioids/alcohol/IM olanzapine)', 'Dependence & withdrawal seizures'],
    'Ataxia, stupor, coma, respiratory depression (flumazenil carries seizure risk in chronic benzodiazepine/TCA use).',
    'Respiratory rate, sedation scale, withdrawal taper plan; avoid co-administering with IM olanzapine within 1 hour.',
    null
  ),
  (
    'zolpidem', 'Zolpidem', array['Ambien', 'Zolfresh'], 'hypnotics',
    'Non-benzodiazepine Z-drug hypnotic',
    'Selective GABA-A alpha-1 subunit positive allosteric modulator.',
    array['Short-term severe insomnia (< 2–4 weeks)'],
    array['Oral'], 'none', 'none', 0,
    'No major adjustment required, monitor sedation.',
    'Reduce initial dose to 5 mg in hepatic impairment and in women / older adults.',
    'Avoid routine use; screen sleep behaviour.',
    array['Complex sleep behaviours (sleep-driving/walking)', 'Next-day impairment', 'Falls in elderly', 'Rebound insomnia & tolerance'],
    'Somnolence to coma, additive respiratory depression with CNS depressants.',
    'Limit duration strictly; review CBT-I non-pharmacological insomnia options first.',
    null
  ),
  (
    'carbamazepine', 'Carbamazepine', array['Tegretol', 'Zen'], 'antiepileptics',
    'Tricyclic carboxamide antiepileptic / mood stabiliser',
    'Blocks use-dependent voltage-gated sodium channels; POTENT pan-CYP inducer (3A4, 2C9, 2C19, 1A2) & auto-inducer!',
    array['Bipolar disorder (alternative mood stabiliser)', 'Focal epilepsy', 'Trigeminal neuralgia'],
    array['Oral'], 'none', 'none', 1,
    'Monitor serum Na+ (causes SIADH/hyponatraemia!).',
    'POTENT ENZYME INDUCER: accelerates clearance of antipsychotics, OCPs (contraceptive failure!), DOACs, warfarin, lamotrigine.',
    'Neural tube defect & teratogenic risk; review folate and alternatives.',
    array['HLA-B*1502 SJS/TEN risk (screen Asian ancestry prior to start!)', 'Aplastic anaemia / agranulocytosis', 'SIADH hyponatraemia', 'Multiple CYP induction interactions'],
    'Ataxia, nystagmus, anticholinergic delirium, coma, AV block.',
    'Baseline HLA-B*1502 testing in at-risk Asian populations BEFORE starting, CBC, LFT, Na+.',
    null
  ),
  (
    'naltrexone', 'Naltrexone', array['ReVia', 'Nodict'], 'substance_use',
    'Competitive mu/kappa opioid receptor antagonist',
    'Blocks endogenous opioid reward in alcohol dependence and exogenous opioids in relapse prevention.',
    array['Alcohol use disorder relapse prevention', 'Opioid use disorder maintenance (only after full opioid detox!)'],
    array['Oral', 'Extended-release IM'], 'none', 'none', 0,
    'Caution in moderate-severe renal impairment.',
    'Caution in acute hepatitis or liver failure; monitor LFTs.',
    'Discuss risk-benefit in pregnancy.',
    array['PRECIPITATED OPIOID WITHDRAWAL if any opioids still active!', 'GI nausea/headache', 'Elevation of transaminases at high doses', 'Loss of opioid analgesia tolerance'],
    'Acute opioid blockade failure if patient attempts to override blockade with large opioid doses (fatal overdose risk).',
    'Verify >= 7–10 days opioid-free + negative UDS/naloxone screen before initiating; baseline LFT.',
    null
  ),
  (
    'buprenorphine', 'Buprenorphine', array['Subutex', 'Addnok'], 'substance_use',
    'Partial mu-opioid agonist / kappa antagonist',
    'High-affinity partial mu-receptor agonist with ceiling effect on respiratory depression.',
    array['Opioid dependence agonist therapy', 'Medically supervised opioid withdrawal'],
    array['Sublingual', 'Depot SC'], 'conditional', 'none', 0,
    'Minimal renal elimination.',
    'Monitor in severe hepatic impairment.',
    'Established option in perinatal opioid maintenance.',
    array['Precipitated withdrawal if given too early before COWS >= 8–12', 'CNS depression with benzodiazepines/alcohol', 'Dental caries (sublingual)'],
    'Delayed prolonged respiratory depression if mixed with benzodiazepines/alcohol.',
    'Verify objective withdrawal (deterministic COWS) before induction to avoid precipitated withdrawal; baseline LFT.',
    null
  ),
  (
    'methylphenidate', 'Methylphenidate', array['Ritalin', 'Concerta', 'Addwize'], 'adhd',
    'CNS psychostimulant (NDRI)',
    'Inhibits dopamine and norepinephrine reuptake transporters (DAT/NET).',
    array['Attention-deficit/hyperactivity disorder (ADHD)', 'Narcolepsy'],
    array['Oral (IR / ER)'], 'none', 'low', 0,
    'Primarily esterase hydrolysis (minimal renal parent excretion).',
    'Minimal CYP dependence.',
    'Assess maternal cardiovascular status and fetal growth.',
    array['Increased heart rate & BP', 'Appetite suppression & growth velocity watch', 'Insomnia', 'Tics/anxiety exacerbation', 'Contraindicated within 14d of MAOI!'],
    'Agitation, hypertension, tachycardia, hyperthermia, psychosis, arrhythmias.',
    'Baseline cardiovascular history/exam + BP, HR, weight and height tracking at every follow-up.',
    null
  ),
  (
    'cyproheptadine', 'Cyproheptadine', array['Periactin', 'Ciplactin'], 'emergency',
    'First-generation antihistamine & 5-HT2A antagonist',
    'Potent H1 and non-selective 5-HT2A/muscarinic antagonist used as adjunctive antidote in moderate-to-severe serotonin syndrome.',
    array['Adjunctive specialist therapy in moderate-to-severe serotonin syndrome (oral/NG only)'],
    array['Oral / NG (no IV formulation)'], 'none', 'none', 3,
    'Caution in urinary retention / renal obstruction.',
    'Hepatic metabolism; caution in liver dysfunction.',
    'Short-term emergency rescue benefit weighs against acute toxidrome mortality.',
    array['Sedation', 'Anticholinergic signs (urinary retention, delirium, blurred vision)'],
    'Anticholinergic delirium/agitation in overdose.',
    'Continuous core temp, clonus, haemodynamic and bowel/bladder monitoring during ICU management.',
    null
  ),
  (
    'donepezil', 'Donepezil', array['Aricept', 'Donep'], 'dementia',
    'Reversible acetylcholinesterase inhibitor',
    'Inhibits central acetylcholinesterase to enhance cholinergic neurotransmission.',
    array['Mild, moderate and severe Alzheimer dementia'],
    array['Oral'], 'conditional', 'none', 0,
    'No major adjustment needed.',
    'CYP2D6/CYP3A4 clearance; caution in hepatic cirrhosis.',
    'Not typically indicated in pregnancy.',
    array['Bradycardia & syncope / AV block!', 'Nausea/diarrhoea', 'Vivid dreams/insomnia (prefer morning dosing if insomnia)', 'Exacerbation of asthma/PUD'],
    'Cholinergic crisis (bradycardia, salivation, bronchospasm, muscle weakness).',
    'Check baseline pulse & ECG (screen sick sinus/AV block) before starting; avoid co-prescribing strong anticholinergics (benztropine, amitriptyline, clozapine reduces efficacy!).',
    null
  )
) as v(
  slug, generic_name, brand_names, category, drug_class, mechanism,
  indications, routes, qt_risk, serotonergic_risk, anticholinergic_burden,
  renal_considerations, hepatic_considerations, pregnancy_lactation,
  adverse_effects, toxicity_overdose, monitoring_summary, _unused
)
on conflict (slug) do nothing;

-- Doses & References for every seeded monograph
insert into public.drug_doses (drug_id, indication_population, starting_dose, titration_schedule, target_dose_range, max_daily_dose, max_daily_mg_numeric)
select d.id, x.indication_population, x.starting_dose, x.titration_schedule, x.target_dose_range, x.max_daily_dose, x.max_mg
from public.drugs d
join (values
  ('haloperidol', 'Adult schizophrenia / acute psychosis', '1–2 mg once or twice daily', 'Increase gradually over days based on response & EPS', '2–10 mg/day (lower end in FEP)', '20 mg/day (10 mg/day in FEP; <= 5 mg in older adults)', 20),
  ('risperidone', 'Adult schizophrenia / acute mania', '1–2 mg/day', 'Increase by 1–2 mg/day after >= 24h', '2–6 mg/day', '8–16 mg/day (EPS rises markedly > 6 mg/day)', 16),
  ('olanzapine', 'Adult schizophrenia / acute mania', '5–10 mg once daily (2.5–5 mg elderly)', 'Titrate in 5 mg steps no more than weekly where stable', '10–20 mg/day', '20 mg/day', 20),
  ('clozapine', 'Treatment-resistant schizophrenia', '12.5 mg once/twice day 1, 25 mg day 2', 'Slow 25 mg/day steps to 300 mg over 2–3 weeks', '200–450 mg/day (guided by plasma level)', '900 mg/day (seizure precaution > 450 mg/d)', 900),
  ('quetiapine', 'Bipolar depression / Schizophrenia', '50 mg HS (bipolar depression) / 25 mg BID (psychosis)', 'Titrate over 4 days to 300 mg/day target', '300 mg/d (bipolar dep); 400–800 mg/d (psychosis/mania)', '800 mg/day', 800),
  ('sertraline', 'Adult MDD / Anxiety / OCD', '25–50 mg once daily', 'Adjust in 50 mg steps every >= 7 days', '50–200 mg/day', '200 mg/day', 200),
  ('escitalopram', 'Adult MDD / GAD', '10 mg once daily (5 mg elderly)', 'May increase to 20 mg after >= 1–2 weeks if adult < 65y', '10–20 mg/day', '20 mg/day (MAX 10 mg/day if >= 65y or hepatic)', 20),
  ('fluoxetine', 'Adult MDD / OCD', '20 mg once every morning', 'Reassess after 2–4 weeks (long half-life)', '20–60 mg/day (up to 60–80 mg in OCD)', '80 mg/day', 80),
  ('venlafaxine', 'Adult MDD / GAD', '37.5–75 mg once daily XR', 'Increase by 75 mg/day at >= 4–7d intervals', '75–225 mg/day', '375 mg/day (specialist supervision)', 375),
  ('lithium', 'Bipolar prophylaxis & acute mania', '300–400 mg/day (divided or HS SR)', 'Check 12h trough level 5–7 days after every dose change', 'Target 12h serum level 0.6–0.8 (prophylaxis), 0.8–1.0 (mania) mmol/L', 'Guided strictly by 12h serum level & renal function', null),
  ('sodium-valproate', 'Acute mania / Bipolar prophylaxis', '500–750 mg/day (20–30 mg/kg loading under inpatient monitoring)', 'Titrate to clinical response & target serum level 50–100 mcg/mL', '750–2000 mg/day', '60 mg/kg/day (strict Pregnancy Prevention)', null),
  ('lamotrigine', 'Bipolar maintenance (STANDARD monotherapy)', '25 mg daily weeks 1–2', '50 mg wk 3–4 -> 100 mg wk 5 -> 200 mg wk 6 (HALVE with valproate!)', '200 mg/day (100 mg/day with valproate)', '400 mg/day (if induced by carbamazepine)', 400),
  ('lorazepam', 'Acute catatonia / agitation', '1–2 mg PO/IM/IV (up to every 6–8h in catatonia protocols)', 'Titrate to symptom relief while watching sedation/respiration', '2–8 mg/day short-term', '10 mg/day (higher only in specialist catatonia protocol)', 10),
  ('zolpidem', 'Severe transient insomnia (< 2–4w)', '5 mg immediately before bedtime', 'Do not escalate beyond 10 mg', '5 mg (women/elderly), 5–10 mg (men)', '10 mg/night', 10),
  ('carbamazepine', 'Bipolar disorder (HLA-B*1502 negative)', '200 mg twice daily (100 mg BID slow start)', 'Increase 200 mg weekly watching auto-induction & Na+', '400–1200 mg/day (serum 4–12 mcg/mL)', '1600 mg/day', 1600),
  ('naltrexone', 'Alcohol use disorder / opioid relapse prevention', '25 mg day 1 -> 50 mg/day (ONLY after opioid-free verified!)', 'Verify LFTs and negative opioid UDS', '50 mg once daily', '50 mg/day (oral); 380 mg q4w IM', 50),
  ('buprenorphine', 'Opioid dependence induction (when COWS >= 8–12)', '2–4 mg SL initial', 'Repeat 2–4 mg if withdrawal persists, avoiding precipitated withdrawal', '8–16 mg/day SL', '24–32 mg/day', 32),
  ('methylphenidate', 'Adult / Paediatric ADHD', '5 mg once/twice daily IR or 18 mg OROS morning', 'Titrate weekly per response & BP/HR/weight', '18–72 mg/day ER (adult)', '72 mg/day (ER adult); 60 mg/day paediatric', 72),
  ('cyproheptadine', 'Moderate-severe serotonin syndrome (specialist adjunct)', '12 mg PO/NG loading dose', 'Follow with 2 mg q2h until response, then 8 mg q6h maintenance', '12–32 mg/24h during acute toxidrome', '32 mg/day', 32),
  ('donepezil', 'Alzheimer dementia', '5 mg once daily (morning if insomnia)', 'Increase to 10 mg only after >= 4–6 weeks tolerance', '5–10 mg/day', '10 mg/day (23 mg high-dose formulation carries higher GI syncope risk)', 23)
) as x(slug, indication_population, starting_dose, titration_schedule, target_dose_range, max_daily_dose, max_mg)
  on d.slug = x.slug
on conflict do nothing;

insert into public.drug_references (drug_id, title, publisher, licence, publication_year)
select id, 'WHO Essential Medicines List & FDA DailyMed / BNF Core Psychiatry Reference (' || generic_name || ')', 'WHO / DailyMed / NICE-BNF', 'Public domain / verify institutional BNF access', 2025
from public.drugs
on conflict do nothing;

-- Curated Rule-Based Drug Interactions Matrix (Layer 1 Deterministic Safety!)
insert into public.drug_interactions (
  drug_a_slug, drug_b_slug, severity, clinical_significance, mechanism_category, summary, management_guidance, source_reference
) values
  ('haloperidol', 'escitalopram', 'major', 'significant', 'qt_prolongation',
    'Additive QTc interval prolongation increasing risk of Torsades de Pointes ventricular arrhythmia.',
    'Check baseline and follow-up ECG (Fridericia QTc), correct hypokalaemia/hypomagnesaemia, and consider sertraline instead of escitalopram.',
    'CredibleMeds / MHRA Escitalopram QTc Safety Update'
  ),
  ('haloperidol', 'quetiapine', 'major', 'significant', 'duplicate_class',
    'Duplicate dopamine-antagonist antipsychotic regimen plus additive QTc prolongation and sedation.',
    'Review clinical indication to consolidate to monotherapy where feasible; monitor QTc and extrapyramidal symptoms.',
    'Maudsley Prescribing Guidelines · Antipsychotic Polypharmacy'
  ),
  ('olanzapine', 'lorazepam', 'contraindicated', 'significant', 'cns_depression',
    'Concurrent parenteral (IM/IV) olanzapine and benzodiazepines risks severe hypotension, bradycardia and fatal respiratory depression.',
    'Do NOT administer parenteral benzodiazepines within 1 hour of IM olanzapine; monitor airway/vitals continuously if overlap occurs orally.',
    'FDA Olanzapine Parenteral Boxed Precaution'
  ),
  ('sertraline', 'venlafaxine', 'major', 'significant', 'serotonergic',
    'Concurrent SSRI + SNRI markedly raises serotonin toxicity risk (clonus, hyperthermia, agitation) with duplicate serotonergic blockade.',
    'Avoid simultaneous full-dose SSRI + SNRI overlap unless tapering carefully under specialist supervision; educate patient on serotonin toxicity symptoms.',
    'Hunter Serotonin Toxicity Criteria / BNF Interactions'
  ),
  ('fluoxetine', 'venlafaxine', 'major', 'significant', 'serotonergic',
    'Fluoxetine inhibits CYP2D6 AND adds serotonergic blockade, raising active venlafaxine/serotonin levels significantly.',
    'Avoid combination; note fluoxetine norfluoxetine inhibition persists up to 5 weeks after stopping.',
    'FDA Prescribing Information · CYP2D6 + Serotonergic Interaction'
  ),
  ('escitalopram', 'venlafaxine', 'major', 'significant', 'serotonergic',
    'Dual SERT inhibition + additive QTc risk.',
    'Avoid duplicate SSRI/SNRI co-prescribing unless strict cross-taper schedule is monitored.',
    'BNF / CredibleMeds'
  ),
  ('lithium', 'haloperidol', 'moderate', 'significant', 'other',
    'Rare encephalopathic / extrapyramidal neurotoxicity reported particularly at high doses or acute mania states.',
    'Maintain 12h serum lithium <= 1.0 mmol/L and moderate haloperidol dosing; stop both immediately if fever/ataxia/confusion/rigidity emerges.',
    'FDA Lithium / Haloperidol Label Warning'
  ),
  ('lithium', 'sertraline', 'moderate', 'theoretical', 'serotonergic',
    'Lithium augments serotonergic transmission; mild-moderate tremor and occasional serotonin toxicity clues when stacked with high-dose SSRIs/SNRIs.',
    'Distinguish benign fine lithium tremor from clonus/hyperreflexia; monitor neuromuscular exam during initiation.',
    'Maudsley Prescribing Guidelines · Serotonergic Augmentation'
  ),
  ('lithium', 'venlafaxine', 'moderate', 'significant', 'serotonergic',
    'Combined lithium + SNRI increases serotonergic toxicity potential.',
    'Educate regarding tremor vs myoclonus/diaphoresis; review alternative combinations or close monitoring.',
    'Maudsley / BNF Interactions'
  ),
  ('sodium-valproate', 'lamotrigine', 'major', 'significant', 'cyp_inhibition',
    'Valproate inhibits UGT1A4 glucuronidation, DOUBLING lamotrigine plasma concentration and sharply raising fatal SJS/TEN rash risk!',
    'Mandatory modified valproate-adjusted lamotrigine titration (start 25 mg alternate days -> max slower titration); stop immediately if rash/fever develops.',
    'FDA Lamotrigine Boxed Warning · Valproate UGT Inhibition'
  ),
  ('carbamazepine', 'clozapine', 'contraindicated', 'significant', 'other',
    'Additive fatal agranulocytosis/bone-marrow suppression risk PLUS potent CYP1A2/3A4 induction collapsing clozapine efficacy.',
    'AVOID co-administration; select an alternative mood stabiliser (e.g. valproate/lithium with haematology review) in patients on clozapine.',
    'Clozapine REMS / MHRA Bone Marrow Contraindication'
  ),
  ('carbamazepine', 'lamotrigine', 'moderate', 'significant', 'cyp_induction',
    'Carbamazepine accelerates lamotrigine glucuronidation (~2x faster clearance), reducing mood-stabilising effect.',
    'Use the enzyme-induced lamotrigine dosing schedule if combined and re-adjust downwards carefully if carbamazepine is stopped.',
    'BNF Lamotrigine Enzyme-Inducer Dosing'
  ),
  ('carbamazepine', 'risperidone', 'major', 'significant', 'cyp_induction',
    'Carbamazepine strongly induces CYP3A4, lowering active risperidone + 9-OH-risperidone levels and risking psychotic relapse.',
    'Monitor clinical stability closely and reassess antipsychotic dosing if co-administered.',
    'FDA Risperidone Prescribing Information'
  ),
  ('carbamazepine', 'quetiapine', 'major', 'significant', 'cyp_induction',
    'Carbamazepine induces CYP3A4 up to 5-fold, dramatically clearing quetiapine below therapeutic levels.',
    'Avoid combination or adjust carefully with specialist supervision.',
    'FDA Quetiapine Prescribing Information'
  ),
  ('fluoxetine', 'risperidone', 'moderate', 'significant', 'cyp_inhibition',
    'Fluoxetine inhibits CYP2D6, raising active risperidone moiety levels and risk of EPS/prolactin elevation.',
    'Monitor for akathisia/parkinsonism and use lower end of risperidone dosing.',
    'FDA Risperidone CYP2D6 Interaction'
  ),
  ('clozapine', 'donepezil', 'moderate', 'significant', 'other',
    'High anticholinergic burden of clozapine pharmacodynamically antagonises pro-cholinergic donepezil.',
    'Review clinical indication if used for cognition; avoid unnecessary antimuscarinic stacking.',
    'Beers Criteria / Anticholinergic Burden Scale'
  ),
  ('naltrexone', 'buprenorphine', 'contraindicated', 'significant', 'other',
    'Naltrexone displaces buprenorphine with intense mu-antagonism, triggering SEVERE precipitated opioid withdrawal.',
    'NEVER combine; ensure complete opioid clearance (typically >= 7–14 days) before naltrexone.',
    'SAMHSA TIP 63 · Opioid Antagonist Precipitated Withdrawal'
  ),
  ('buprenorphine', 'lorazepam', 'major', 'significant', 'cns_depression',
    'Co-prescribing opioids/buprenorphine with benzodiazepines increases profound sedation, coma and fatal respiratory depression risk.',
    'Only combine under documented specialist necessity at minimal doses with naloxone harm-reduction education.',
    'FDA Boxed Warning · Opioids + Benzodiazepines'
  )
on conflict (drug_a_slug, drug_b_slug, mechanism_category) do nothing;

-- Register all 14 Psychiatry Instruments + Medical Calculators cleanly with Licensing Governance!
insert into public.clinical_tools (
  slug, kind, short_name, title, summary, licence_status, licence_holder,
  validation_population, limitations, thresholds, references_meta, sort_order
) values
  (
    'digital-mse', 'mse', 'MSE', 'Digital Mental Status Examination (MSE)',
    'Structured 10-domain psychiatric Mental Status Examination preserving Present / Absent / Not assessed / Unknown / Contradictory states.',
    'public_domain', 'MEDIQ Structured Clinical Schema',
    'General adult, geriatric and adolescent psychiatric interviews',
    'Point-in-time cross-sectional clinical observation; collateral and physical/neurological exam still required.',
    '[]'::jsonb, '[{"title":"Kaplan & Sadock MSE Framework","licence":"Standard clinical semiotics"}]'::jsonb, 1
  ),
  (
    'suicide-safety-plan', 'safety_plan', 'Safety Plan', 'Suicide Risk Assessment & Structured Safety Plan',
    'Guided clinical formulation (ideation, intent, plan, means, protective factors) and collaborative 6-step safety planning without numeric risk false reassurance.',
    'open_research', 'Stanley & Brown Collaborative Safety Planning Principles / NICE NG225',
    'Adolescent and adult acute self-harm / suicidal presentations',
    'NEVER rely on a numeric score alone to rule out suicide risk or defer emergency safety intervention (NICE NG225).',
    '[]'::jsonb, '[{"title":"NICE NG225 Self-harm assessment and management","licence":"Verify NICE terms"}]'::jsonb, 2
  ),
  (
    'ciwa-ar', 'rating_scale', 'CIWA-Ar', 'Clinical Institute Withdrawal Assessment of Alcohol Scale, Revised',
    'Validated 10-item deterministic clinician-rated alcohol withdrawal severity scale (0–67) guiding symptom-triggered monitoring.',
    'public_domain', 'Sullivan et al., 1989 (Public-domain clinical scale)',
    'Hospitalised and outpatient adults in suspected alcohol withdrawal',
    'Cannot differentiate delirium tremens from other causes of delirium/infection without medical assessment; scores unreliable in uncommunicative patients.',
    '[{"range":"0–8","label":"Minimal / absent withdrawal"},{"range":"9–19","label":"Moderate withdrawal"},{"range":">= 20","label":"Severe withdrawal — high DT / seizure precaution"}]'::jsonb,
    '[{"title":"Sullivan JT et al. Br J Addict 1989;84:1353–1357","licence":"Public domain instrument"}]'::jsonb, 3
  ),
  (
    'cows', 'rating_scale', 'COWS', 'Clinical Opiate Withdrawal Scale',
    '11-item objective clinician-administered scale (0–48) verifying opioid withdrawal before partial-agonist induction.',
    'public_domain', 'Wesson & Ling, 2003 / SAMHSA Public Domain',
    'Adults withdrawing from short-acting or long-acting opioids',
    'Assess objective signs carefully to avoid buprenorphine precipitated withdrawal; not validated for acute opioid intoxication.',
    '[{"range":"5–12","label":"Mild withdrawal"},{"range":"13–24","label":"Moderate withdrawal (typical induction threshold >= 8–12)"},{"range":"25–36","label":"Moderately severe"},{"range":"> 36","label":"Severe withdrawal"}]'::jsonb,
    '[{"title":"Wesson DR, Ling W. J Psychoactive Drugs 2003;35:253–259","licence":"Public domain SAMHSA TIP"}]'::jsonb, 4
  ),
  (
    'ymrs', 'rating_scale', 'YMRS', 'Young Mania Rating Scale',
    '11-item clinician-rated mania severity scale (0–60) weighting irritability, speech, content and disruptive aggression.',
    'open_research', 'Young et al., 1978 (Br J Psychiatry) — verify local institutional licence for commercial trials',
    'Adults & adolescents presenting with manic or hypomanic episodes',
    'Requires skilled rater interview plus 48h behavioural observation; cannot distinguish organic/substance mania.',
    '[{"range":"0–12","label":"Minimal / euthymic remission"},{"range":"13–19","label":"Minimal / hypomanic symptoms"},{"range":"20–25","label":"Mild mania"},{"range":"26–37","label":"Moderate mania"},{"range":"38–60","label":"Severe mania"}]'::jsonb,
    '[{"title":"Young RC et al. Br J Psychiatry 1978;133:429–435"}]'::jsonb, 5
  ),
  (
    'madrs', 'rating_scale', 'MADRS', 'Montgomery–Asberg Depression Rating Scale',
    '10-item clinician-rated depression severity score (0–60) sensitive to symptomatic change.',
    'open_research', 'Montgomery & Asberg, 1979 (verify institutional/Mapi commercial licensing)',
    'Adults with major depressive episode or bipolar depression',
    'Focuses on core psychological/cognitive depressive symptoms; omits atypical hypersomnia/hyperphagia.',
    '[{"range":"0–6","label":"Normal / symptom absent"},{"range":"7–19","label":"Mild depression"},{"range":"20–34","label":"Moderate depression"},{"range":">= 35","label":"Severe depression"}]'::jsonb,
    '[{"title":"Montgomery SA, Asberg M. Br J Psychiatry 1979;134:382–389"}]'::jsonb, 6
  ),
  (
    'ham-d', 'rating_scale', 'HAM-D 17', 'Hamilton Depression Rating Scale (17-item)',
    'Classic 17-item clinician-rated depressive severity scale (0–52) assessing somatic anxiety, sleep, guilt and suicidality.',
    'public_domain', 'Hamilton M, 1960 (Public domain structured instrument)',
    'Adults diagnosed with depressive disorder (tracking severity/remission)',
    'Heavily weighted toward somatic/sleep items which medical illness can elevate.',
    '[{"range":"0–7","label":"Remission / normal"},{"range":"8–16","label":"Mild depression"},{"range":"17–23","label":"Moderate depression"},{"range":">= 24","label":"Severe depression"}]'::jsonb,
    '[{"title":"Hamilton M. J Neurol Neurosurg Psychiatry 1960;23:56–62"}]'::jsonb, 7
  ),
  (
    'bprs', 'rating_scale', 'BPRS-18', 'Brief Psychiatric Rating Scale (18-item)',
    '18-item clinician-rated psychopathology scale (1–7 per item, total 18–126) tracking psychosis, mood and hostility.',
    'public_domain', 'Overall & Gorham, 1962',
    'Inpatient and outpatient psychotic and severe affective syndromes',
    'Requires trained clinician observation + brief semi-structured interview.',
    '[{"range":"18–30","label":"Minimal / borderline"},{"range":"31–40","label":"Mildly ill"},{"range":"41–52","label":"Moderately ill"},{"range":">= 53","label":"Markedly to severely ill"}]'::jsonb,
    '[{"title":"Overall JE, Gorham DR. Psychol Rep 1962;10:799–812"}]'::jsonb, 8
  ),
  (
    'aims', 'rating_scale', 'AIMS', 'Abnormal Involuntary Movement Scale (NIMH)',
    'Standardised 12-item NIMH examination detecting tardive dyskinesia across orofacial, extremity, trunk and global domains.',
    'public_domain', 'US National Institute of Mental Health (1976 public domain)',
    'Patients receiving or withdrawn from dopamine receptor antagonists',
    'Scores >= 2 in >= 2 regions or >= 3 in 1 region (items 1–7) meet Schooler-Kane screening clue for tardive dyskinesia.',
    '[{"range":"Items 1–7 < 2","label":"No probable dyskinesia criteria met"},{"range":">= 2 on >= 2 items or >= 3 on 1 item","label":"Screen positive for probable tardive dyskinesia"}]'::jsonb,
    '[{"title":"Guy W. ECDEU Assessment Manual for Psychopharmacology, NIMH 1976"}]'::jsonb, 9
  ),
  (
    'bars', 'rating_scale', 'BARS', 'Barnes Akathisia Rating Scale',
    'Objective restlessness, subjective awareness, subjective distress (0–3 each) plus 0–5 global akathisia severity score.',
    'open_research', 'Barnes TRE, 1989 (Br J Psychiatry)',
    'Patients exposed to antipsychotics, SSRIs or metoclopramide',
    'Global score >= 2 (mild or greater) confirms clinically relevant akathisia; inspect seated AND standing.',
    '[{"range":"Global 0–1","label":"Absent / questionable"},{"range":"Global 2–3","label":"Mild–moderate akathisia"},{"range":"Global 4–5","label":"Marked–severe akathisia (elevated distress/suicide risk)"}]'::jsonb,
    '[{"title":"Barnes TRE. Br J Psychiatry 1989;154:672–676"}]'::jsonb, 10
  ),
  (
    'sas', 'rating_scale', 'SAS', 'Simpson–Angus Extrapyramidal Side Effect Scale',
    '10-item neurological EPS examination (gait, arm dropping, rigidity, glabellar tap, tremor, salivation; mean 0–4.0).',
    'public_domain', 'Simpson & Angus, 1970',
    'Drug-induced parkinsonism evaluation',
    'Mean score >= 0.3 suggests clinically significant parkinsonism; heavy focus on rigidity vs bradykinesia.',
    '[{"range":"Mean < 0.3","label":"Normal / minimal EPS"},{"range":"Mean 0.3–1.0","label":"Mild-moderate drug-induced parkinsonism"},{"range":"Mean > 1.0","label":"Marked–severe extrapyramidal syndrome"}]'::jsonb,
    '[{"title":"Simpson GM, Angus JWS. Acta Psychiatr Scand 1970;212:11–19"}]'::jsonb, 11
  ),
  (
    'panss', 'rating_scale', 'PANSS', 'Positive and Negative Syndrome Scale (Licensed Entry)',
    'Restricted third-party instrument (MHS Inc.). Verbatim items omitted per copyright governance; enter externally licensed total scores cleanly.',
    'restricted_permission_required', 'Multi-Health Systems (MHS Inc.) — Licence required before full reproduction',
    'Adults with schizophrenia spectrum disorders',
    'Items not reproduced here without MHS licence. External Positive (7–49), Negative (7–49), General (16–112), Total (30–210) scores can still be tracked.',
    '[{"range":"Total 30–57","label":"Borderline / mild"},{"range":"Total 58–74","label":"Mildly ill (Leucht et al.)"},{"range":"Total 75–94","label":"Moderately ill"},{"range":">= 95","label":"Markedly / severely ill"}]'::jsonb,
    '[{"title":"Kay SR et al. Schizophr Bull 1987 · Leucht et al. 2005","licence":"Copyright Multi-Health Systems"}]'::jsonb, 12
  ),
  (
    'moca', 'rating_scale', 'MoCA', 'Montreal Cognitive Assessment (Licensed Entry)',
    'Restricted cognitive screen (MoCA Test Inc.). Verbatim tasks omitted per copyright governance; log verified external score against thresholds.',
    'restricted_permission_required', 'MoCA Test Inc. — Official training/certification required',
    'Mild cognitive impairment & neurocognitive screening in adults',
    'Items omitted per MoCA copyright. Note standard +1 education point (< 12y schooling) applies externally on official form.',
    '[{"range":">= 26 / 30","label":"Normal cognitive screen"},{"range":"18–25","label":"Mild cognitive impairment range"},{"range":"< 18","label":"Moderate–severe cognitive impairment range"}]'::jsonb,
    '[{"title":"Nasreddine ZS et al. JAGS 2005 · mocacognition.com","licence":"Copyright MoCA Test Inc."}]'::jsonb, 13
  ),
  (
    'mmse', 'rating_scale', 'MMSE', 'Mini-Mental State Examination (Licensed Entry)',
    'Restricted cognitive screen (PAR, Inc.). Verbatim items omitted per copyright governance; log authorised external score cleanly.',
    'restricted_permission_required', 'Psychological Assessment Resources (PAR, Inc.) — Formal licence required',
    'Cognitive impairment screening (low sensitivity in early frontal/MCI changes)',
    'Items omitted per PAR Inc. copyright; score heavily influenced by language and formal education.',
    '[{"range":"24–30","label":"No significant cognitive impairment detected"},{"range":"18–23","label":"Mild impairment range"},{"range":"<= 17","label":"Severe impairment range"}]'::jsonb,
    '[{"title":"Folstein MF et al. J Psychiatr Res 1975","licence":"Copyright PAR, Inc."}]'::jsonb, 14
  ),
  (
    'medical-calculators', 'calculator', 'Calculators', 'Deterministic Psychiatric Medical Calculators',
    'Tested deterministic equations: BMI, CKD-EPI eGFR & Cockcroft-Gault CrCl, Renal/Hepatic Adjustment helper, Corrected Calcium, Anion Gap, ABG Acid-Base, QTc (Bazett/Fridericia), Electrolytes, and CPZ/Diazepam Equivalents.',
    'public_domain', 'MEDIQ Deterministic Calculator Engine (Unit Tested)',
    'Adult clinical calculations with stated equations, units and clinical assumptions',
    'Pediatric/pregnancy extremes, amputees and unstable acute kidney injury deviate from steady-state equations.',
    '[]'::jsonb, '[{"title":"CKD-EPI 2021 · Fridericia/Bazett QTc · Payne Ca · Winter Formula","licence":"Standard clinical mathematics"}]'::jsonb, 15
  )
on conflict (slug) do nothing;

-- Seed Postgraduate Psychiatry Question Bank & Verified Clinical Vignettes / OSCEs
with sp as (select id from public.specialties where slug = 'psychiatry' limit 1)
insert into public.question_banks (specialty_id, slug, title, description, exam_level, status)
select sp.id, 'pg-psychiatry-core', 'Postgraduate Psychiatry Core Bank (ICD-11 & Emergencies)',
  'Curated MCQs, clinical vignettes, short/long cases and OSCE stations mapped to WHO ICD-11 and core psychiatry competencies.',
  'postgraduate', 'published'
from sp
on conflict (slug) do nothing;

-- Seed 8 richly sourced MCQs / Vignettes + Explanations across core Psychiatry areas
do $$
declare
  v_bank uuid;
  v_cat_emergency uuid;
  v_cat_mood uuid;
  v_cat_psychosis uuid;
  v_cat_pharma uuid;
  v_cat_substance uuid;
  v_q uuid;
begin
  select id into v_bank from public.question_banks where slug = 'pg-psychiatry-core' limit 1;
  select id into v_cat_emergency from public.content_categories where slug = 'emergency-psychiatry' limit 1;
  select id into v_cat_mood from public.content_categories where slug = 'mood-disorders' limit 1;
  select id into v_cat_psychosis from public.content_categories where slug = 'psychotic-disorders' limit 1;
  select id into v_cat_pharma from public.content_categories where slug = 'psychopharmacology' limit 1;
  select id into v_cat_substance from public.content_categories where slug = 'substance-use-disorders' limit 1;

  if v_bank is null or v_cat_emergency is null then return; end if;

  -- Q1: Lithium + Valproate/Lamotrigine vs UGT/renal toxicity vignette
  if not exists (select 1 from public.questions where source_citation like '%Vignette Q1%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_pharma, 'vignette', 'postgraduate',
      'Which immediate laboratory and medication step is highest priority?',
      'A 44-year-old stable on lithium carbonate 900 mg/day develops coarse bilateral hand tremor, slurred speech and unsteadiness 6 days after taking regular diclofenac for knee pain. Last month routine trough lithium was 0.8 mmol/L.',
      'Maudsley Prescribing Guidelines & EXTRIP Lithium Poisoning Guidance (Vignette Q1)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Hold lithium and diclofenac immediately, draw stat non-lithium-heparin serum lithium + RFT/electrolytes + ECG, and rehydrate cautiously', true, 1),
      (v_q, 'B', 'Wait for an outpatient routine 12-hour trough level next week since the previous level was 0.8 mmol/L', false, 2),
      (v_q, 'C', 'Add propranolol 40 mg TDS to suppress coarse tremor while continuing diclofenac', false, 3),
      (v_q, 'D', 'Switch diclofenac immediately to furosemide and bendroflumethiazide to accelerate urinary excretion', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'NSAIDs reduce renal prostaglandin-mediated glomerular filtration and increase proximal tubular lithium reabsorption, precipitating acute-on-chronic lithium toxicity. Coarse tremor, dysarthria and ataxia indicate neurotoxicity regardless of prior steady-state levels. Lithium and NSAID must be stopped immediately with stat labs (non-lithium-heparin tube), ECG and cautious isotonic saline volume restoration.',
      'Propranolol treats benign fine lithium tremor, never coarse tremor/dysarthria. Thiazide and loop diuretics paradoxically raise serum lithium further via proximal Na+/Li+ reabsorption.',
      array['Coarse tremor + ataxia + dysarthria = neurotoxicity emergency', 'Never use lithium-heparin specimen tubes for lithium levels', 'Avoid thiazides, NSAIDs and ACEi/ARBs in acute toxicity'],
      'Maudsley Prescribing Guidelines / EXTRIP Workgroup'
    );
  end if;

  -- Q2: Serotonin syndrome vs NMS differentiation (Hunter criteria)
  if not exists (select 1 from public.questions where source_citation like '%Vignette Q2%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_emergency, 'vignette', 'postgraduate',
      'Which physical finding best distinguishes Serotonin Syndrome (Hunter Criteria) from Neuroleptic Malignant Syndrome?',
      'A 29-year-old receiving venlafaxine 225 mg/day is started on linezolid for an inpatient infection and develops fever 38.9C, diaphoresis, agitation and lower-limb neuromuscular signs.',
      'Hunter Serotonin Toxicity Criteria · Dunkley et al., QJM 2003 (Vignette Q2)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Spontaneous or inducible ankle clonus with brisk hyperreflexia', true, 1),
      (v_q, 'B', 'Lead-pipe generalised rigidity with hyporeflexia', false, 2),
      (v_q, 'C', 'Gradual symptom evolution over 7–14 days after exposure', false, 3),
      (v_q, 'D', 'Marked leukopenia and hypokalaemia', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'Linezolid has reversible MAO-A inhibition and rapidly precipitates serotonin toxicity when combined with SNRIs/SSRIs. Under the deterministic Hunter Serotonin Toxicity Criteria, clonus (spontaneous, inducible or ocular) and hyperreflexia reliably identify serotonin syndrome within hours (<24h), whereas NMS classically shows lead-pipe rigidity and bradyreflexia evolving over days.',
      'Lead-pipe rigidity + hyporeflexia + slower evolution characterise NMS rather than serotonin toxicity.',
      array['Linezolid is an MAOI antibiotic — check before prescribing on SSRIs/SNRIs', 'Clonus + hyperreflexia = Serotonin toxicity; Lead-pipe rigidity = NMS'],
      'Dunkley EJ et al. QJM 2003;96:635–642'
    );
  end if;

  -- Q3: Alcohol withdrawal + Wernicke thiamine timing
  if not exists (select 1 from public.questions where source_citation like '%MCQ Q3%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_substance, 'vignette', 'postgraduate',
      'What is the critical immediate sequence of medical interventions?',
      'A malnourished man with 12 years of daily heavy alcohol use arrives confused, ataxic with bilateral lateral gaze palsy, pulse 118/min and capillary glucose 2.8 mmol/L.',
      'NICE CG100 Alcohol-use Disorders: Physical Complications (MCQ Q3)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Administer high-dose parenteral thiamine BEFORE or simultaneously with IV dextrose correction', true, 1),
      (v_q, 'B', 'Correct hypoglycaemia with 50% dextrose first and give oral thiamine 50 mg once alert tomorrow', false, 2),
      (v_q, 'C', 'Start oral disulfiram 250 mg stat to prevent further drinking', false, 3),
      (v_q, 'D', 'Administer haloperidol 10 mg IV as primary treatment for confusion', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'Confusion, ataxia and ophthalmoplegia constitute Wernicke encephalopathy alongside hypoglycaemia. Parenteral thiamine (IV/IM) must be given prior to or alongside glucose infusions because thiamine-depleted glucose metabolism exhausts remaining cofactor and accelerates irreversible Korsakoff mamillary body necrosis. Do not delay glucose once thiamine is being infused.',
      'Oral thiamine has poor erratic GI absorption in malnourished chronic alcohol users (< 5 mg absorbed per dose). Disulfiram is strictly contraindicated with recent alcohol or encephalopathy.',
      array['Classic Wernicke triad appears fully in < 20% — treat presumptively!', 'Parenteral thiamine before/with IV glucose; correct Mg2+ as cofactor'],
      'NICE CG100 · EFNS Wernicke Guidelines'
    );
  end if;

  -- Q4: Clozapine re-titration rule after missed doses
  if not exists (select 1 from public.questions where source_citation like '%MCQ Q4%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_psychosis, 'mcq', 'postgraduate',
      'A patient stabilised on clozapine 400 mg/day misses all doses for 72 hours (3 days). What is the safest management step?',
      null,
      'Clozapine REMS & Maudsley Prescribing Guidelines (MCQ Q4)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Restart at 12.5 mg once/twice daily and re-titrate gradually from the beginning', true, 1),
      (v_q, 'B', 'Resume full 400 mg/day immediately to prevent psychotic relapse', false, 2),
      (v_q, 'C', 'Resume at 200 mg twice daily with prophylactic lorazepam', false, 3),
      (v_q, 'D', 'Discontinue clozapine permanently because >48h interruption prevents re-challenge', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'Tolerance to clozapine alpha-1 adrenergic orthostasis, sinus tachycardia and seizure threshold loss fades rapidly after >48 hours without medication. Resuming full therapeutic dose after >= 48 hours risks severe hypotension, syncope and cardiovascular collapse. Restart cleanly at 12.5 mg (check CBC/ANC rules per elapsed gap) and re-titrate.',
      'Also watch smoking cessation on an inpatient smoke-free ward — tobacco polycyclic aromatic hydrocarbons induce CYP1A2, so stopping smoking causes clozapine serum levels to climb sharply within days!',
      array['> 48 hours missed clozapine = mandatory 12.5 mg restart', 'Tobacco smoke induces CYP1A2 — ward smoking ban raises clozapine levels'],
      'FDA Clozapine Prescribing Information / Maudsley'
    );
  end if;

  -- Q5: Lamotrigine + Valproate interaction
  if not exists (select 1 from public.questions where source_citation like '%MCQ Q5%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_mood, 'mcq', 'postgraduate',
      'A patient with bipolar depression taking sodium valproate 1000 mg/day is being started on adjunctive lamotrigine. Why must lamotrigine initiation be halved (25 mg alternate days weeks 1–2)?',
      null,
      'FDA Lamotrigine Prescribing Information · UGT1A4 Interaction (MCQ Q5)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Valproate inhibits glucuronidation, doubling lamotrigine levels and elevating Stevens-Johnson Syndrome (SJS/TEN) risk', true, 1),
      (v_q, 'B', 'Valproate induces CYP3A4 so faster clearance requires loading', false, 2),
      (v_q, 'C', 'Lamotrigine causes direct renal proximal tubular toxicity when mixed with valproate', false, 3),
      (v_q, 'D', 'Valproate prevents oral absorption requiring sublingual lamotrigine', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'Sodium valproate inhibits UGT1A4 glucuronidation, more than doubling lamotrigine half-life (~70 hours). Rapid escalation on top of valproate markedly elevates incidence of serious rash including SJS/TEN.',
      'Carbamazepine has the opposite effect (induces glucuronidation and lowers lamotrigine levels).',
      array['Valproate + Lamotrigine -> halve lamotrigine starting & target doses', 'Stop immediately at any systemic rash or mucosal lesion'],
      'FDA Lamotrigine Label / BNF'
    );
  end if;

  -- Q6: First-episode psychosis ICD-11 duration vs DSM distinction
  if not exists (select 1 from public.questions where source_citation like '%MCQ Q6%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_psychosis, 'mcq', 'postgraduate',
      'Under WHO ICD-11 Clinical Descriptions and Diagnostic Requirements (CDDR), what minimum symptom duration is required for Schizophrenia (6A20)?',
      null,
      'WHO ICD-11 CDDR · Schizophrenia 6A20 (MCQ Q6)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'At least 1 month of characteristic symptoms (not better explained by substance/medical/affective episode)', true, 1),
      (v_q, 'B', 'At least 6 months including prodromal/residual phases as the mandatory ICD-11 threshold', false, 2),
      (v_q, 'C', 'At least 2 weeks of hallucinations without negative symptoms', false, 3),
      (v_q, 'D', 'Single isolated nocturnal hypnagogic hallucination is sufficient', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'WHO ICD-11 Schizophrenia (6A20) requires at least 2 characteristic symptoms (at least one core positive symptom such as persistent delusions, hallucinations, disorganised thinking or passivity/experiences of influence/control) present most of the time for at least 1 month, whereas DSM-5-TR requires >= 6 months total duration (1 month active + prodrome/residual).',
      'Under 1 month acute polymorphic onset without prodromal duration meets ICD-11 Acute and transient psychotic disorder (6A23) rather than Schizophrenia.',
      array['ICD-11 Schizophrenia (6A20) >= 1 month; DSM-5 >= 6 months', 'Use ICD-11 first-rank & disorganisation requirements alongside course specifiers'],
      'World Health Organization · ICD-11 CDDR (2024/2026)'
    );
  end if;

  -- Q7: Catatonia + avoiding neuroleptic worsening
  if not exists (select 1 from public.questions where source_citation like '%MCQ Q7%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, source_citation)
    values (
      v_bank, v_cat_emergency, 'vignette', 'postgraduate',
      'Which immediate pharmacotherapeutic caution applies prior to diagnosing schizophrenia?',
      'A 23-year-old presents mute, maintaining awkward posturing of raised arms, waxy flexibility and refusal of oral fluids for 48 hours. Temperature is 37.1C and vitals are stable.',
      'WHO ICD-11 CDDR · Catatonia 6A40 & Maudsley Guidelines (MCQ Q7)'
    ) returning id into v_q;
    insert into public.question_options (question_id, option_label, option_text, is_correct, sort_order) values
      (v_q, 'A', 'Prioritise benzodiazepine (lorazepam challenge) and medical exclusion while holding high-potency dopamine antagonists to avoid precipitating NMS', true, 1),
      (v_q, 'B', 'Administer high-dose IV haloperidol bolus immediately to break negativism', false, 2),
      (v_q, 'C', 'Diagnose severe melancholic depression solely and discharge for outpatient CBT', false, 3),
      (v_q, 'D', 'Give intramuscular benztropine without fluids or venous thromboprophylaxis', false, 4);
    insert into public.question_explanations (question_id, correct_rationale, distractor_notes, key_takeaways, source_citation) values (
      v_q,
      'In ICD-11, Catatonia (6A40) is an independent diagnostic grouping recognisable across mood, psychotic and medical disorders. High-potency dopamine blockers worsen catatonia and risk malignant catatonia / NMS conversion. Parenteral/oral lorazepam challenge (alongside hydration, VTE watch, and organic exclusion e.g. anti-NMDA encephalitis) is first-line, escalating to ECT if refractory or malignant features emerge.',
      'Giving IV haloperidol in undifferentiated catatonia is a dangerous clinical error.',
      array['Screen fever + autonomic instability for malignant catatonia', 'Avoid high-potency neuroleptics in acute undifferentiated catatonia'],
      'WHO ICD-11 CDDR 6A40 · Sienaert et al. Catatonia Guidelines'
    );
  end if;

  -- Q8: OSCE / Viva Scenario seeded prompt
  if not exists (select 1 from public.questions where source_citation like '%OSCE Q8%') then
    insert into public.questions (bank_id, category_id, question_type, difficulty, stem, clinical_vignette, model_answer_points, source_citation)
    values (
      v_bank, v_cat_emergency, 'osce_station', 'postgraduate',
      'Viva / OSCE Counselling & Risk Check: Starting Lithium Prophylaxis',
      'Counsel an adult patient with Bipolar Type I disorder recovering from acute mania about initiating lithium carbonate, required monitoring, pregnancy/NSAID precautions and toxicity red flags.',
      array[
        'Explain expected clinical benefit (mood stabilisation & suicide risk reduction) and slow onset over weeks',
        'Verify pre-treatment labs: RFT/eGFR, electrolytes, TSH, corrected Ca2+, ECG if >=50y or cardiac history, pregnancy test/contraception',
        'Explain timing of 12-hour post-dose trough blood levels (weekly initially until stable, then q3 months; RFT/TSH/Ca q6 months)',
        'Counsel hydration maintenance and salt balance (avoid crash diets, severe gastroenteritis neglect)',
        'Highlight dangerous drug interactions: NSAIDs (ibuprofen/diclofenac), ACEi/ARBs, thiazide diuretics',
        'List toxicity red flags requiring urgent stopping & medical review: coarse tremor, persistent vomiting/diarrhoea, ataxia, slurred speech, confusion'
      ],
      'NICE CG185 Bipolar Disorder & Maudsley Lithium Counselling Checklist (OSCE Q8)'
    ) returning id into v_q;
  end if;
end $$;
