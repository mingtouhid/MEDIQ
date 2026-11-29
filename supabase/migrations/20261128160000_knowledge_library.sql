-- =============================================================================
-- M2 Knowledge Library & Editorial Governance (Blueprint Part 8, §15 Domain B).
-- Enforces:
--   * Public/authenticated read ONLY for status = 'published'
--   * Draft/submitted/review visibility and mutations gated by content.edit /
--     content.approve (faculty_editor in MFA aal2 session)
--   * Separate author/submit (content.edit) and approve/publish (content.approve)
--   * Every published topic requires >= 1 clinical section and >= 1 reference
-- =============================================================================

create table public.specialties (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name       text not null check (char_length(name) between 2 and 100),
  is_active  boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.content_categories (
  id           uuid primary key default gen_random_uuid(),
  specialty_id uuid not null references public.specialties(id) on delete cascade,
  slug         text not null check (slug ~ '^[a-z0-9-]+$'),
  name         text not null check (char_length(name) between 2 and 120),
  description  text not null default '' check (char_length(description) <= 400),
  sort_order   integer not null default 0,
  unique (specialty_id, slug)
);
create index content_categories_specialty_idx on public.content_categories(specialty_id, sort_order);

create table public.topics (
  id                  uuid primary key default gen_random_uuid(),
  specialty_id        uuid not null references public.specialties(id) on delete restrict,
  category_id         uuid not null references public.content_categories(id) on delete restrict,
  slug                text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title               text not null check (char_length(title) between 2 and 160),
  summary             text not null check (char_length(summary) between 10 and 600),
  status              text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'archived')),
  linked_icd_entities jsonb not null default '[]'::jsonb,
  current_version     integer not null default 1 check (current_version >= 1),
  author_id           uuid references public.profiles(id) on delete set null,
  reviewer_id         uuid references public.profiles(id) on delete set null,
  approved_at         timestamptz,
  published_at        timestamptz,
  next_review_at      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  search_vector       tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, ''))
  ) stored
);
create index topics_category_idx on public.topics(category_id);
create index topics_status_idx on public.topics(status, updated_at desc);
create index topics_author_idx on public.topics(author_id);
create index topics_reviewer_idx on public.topics(reviewer_id);
create index topics_search_idx on public.topics using gin (search_vector);

create trigger topics_touch before update on public.topics
  for each row execute function private.touch_updated_at();

create table public.topic_sections (
  id            uuid primary key default gen_random_uuid(),
  topic_id      uuid not null references public.topics(id) on delete cascade,
  mode          text not null check (mode in ('clinical', 'academic')),
  section_key   text not null check (section_key ~ '^[a-z0-9_-]+$'),
  title         text not null check (char_length(title) between 1 and 120),
  body_markdown text not null check (char_length(body_markdown) between 1 and 30000),
  sort_order    integer not null default 0,
  updated_at    timestamptz not null default now(),
  unique (topic_id, mode, section_key)
);
create index topic_sections_topic_idx on public.topic_sections(topic_id, mode, sort_order);

create trigger topic_sections_touch before update on public.topic_sections
  for each row execute function private.touch_updated_at();

create table public.clinical_references (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 2 and 300),
  publisher        text not null check (char_length(publisher) between 2 and 160),
  source_type      text not null check (source_type in ('guideline', 'review', 'textbook', 'primary_study', 'official_classification', 'monograph')),
  publication_year smallint check (publication_year between 1900 and 2100),
  identifier       text check (char_length(identifier) <= 200),
  canonical_url    text check (char_length(canonical_url) <= 500),
  licence          text not null default 'Verify publisher terms' check (char_length(licence) <= 160),
  evidence_level   text check (char_length(evidence_level) <= 80),
  created_at       timestamptz not null default now()
);

create table public.topic_references (
  topic_id      uuid not null references public.topics(id) on delete cascade,
  reference_id  uuid not null references public.clinical_references(id) on delete cascade,
  citation_note text check (char_length(citation_note) <= 300),
  section_key   text check (char_length(section_key) <= 80),
  primary key (topic_id, reference_id)
);
create index topic_references_ref_idx on public.topic_references(reference_id);

create table public.content_reviews (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.topics(id) on delete cascade,
  version     integer not null,
  from_status text not null,
  to_status   text not null,
  actor_id    uuid references public.profiles(id) on delete set null,
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index content_reviews_topic_idx on public.content_reviews(topic_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Seed Psychiatry specialty and 24 taxonomy categories (Blueprint §26)
-- ---------------------------------------------------------------------------
insert into public.specialties (slug, name, is_active, sort_order)
values ('psychiatry', 'Psychiatry', true, 1)
on conflict (slug) do nothing;

insert into public.content_categories (specialty_id, slug, name, sort_order)
select s.id, v.slug, v.name, v.sort_order
from public.specialties s
cross join (values
  ('psychopathology', 'Psychopathology', 1),
  ('neuroanatomy-neurophysiology', 'Neuroanatomy and neurophysiology', 2),
  ('neurochemistry', 'Neurochemistry', 3),
  ('classification-systems', 'Classification systems', 4),
  ('psychotic-disorders', 'Psychotic disorders', 5),
  ('mood-disorders', 'Mood disorders', 6),
  ('anxiety-fear-disorders', 'Anxiety and fear-related disorders', 7),
  ('ocd-related-disorders', 'OCD-related disorders', 8),
  ('trauma-related-disorders', 'Trauma-related disorders', 9),
  ('dissociative-disorders', 'Dissociative disorders', 10),
  ('somatic-distress-disorders', 'Somatic distress disorders', 11),
  ('personality-disorders', 'Personality disorders', 12),
  ('neurodevelopmental-disorders', 'Neurodevelopmental disorders', 13),
  ('neurocognitive-disorders', 'Neurocognitive disorders', 14),
  ('substance-use-disorders', 'Substance-use disorders', 15),
  ('sleep-disorders', 'Sleep disorders', 16),
  ('sexual-health', 'Sexual health', 17),
  ('child-adolescent-psychiatry', 'Child and adolescent psychiatry', 18),
  ('geriatric-psychiatry', 'Geriatric psychiatry', 19),
  ('emergency-psychiatry', 'Emergency psychiatry', 20),
  ('psychopharmacology', 'Psychopharmacology', 21),
  ('psychotherapy', 'Psychotherapy', 22),
  ('forensic-psychiatry', 'Forensic psychiatry', 23),
  ('community-psychiatry', 'Community psychiatry', 24)
) as v(slug, name, sort_order)
where s.slug = 'psychiatry'
on conflict (specialty_id, slug) do nothing;

-- ---------------------------------------------------------------------------
-- Grants & Row Level Security
-- ---------------------------------------------------------------------------
alter table public.specialties enable row level security;
alter table public.content_categories enable row level security;
alter table public.topics enable row level security;
alter table public.topic_sections enable row level security;
alter table public.clinical_references enable row level security;
alter table public.topic_references enable row level security;
alter table public.content_reviews enable row level security;

revoke all on public.specialties, public.content_categories, public.topics,
  public.topic_sections, public.clinical_references, public.topic_references,
  public.content_reviews from anon, authenticated;

grant select on public.specialties, public.content_categories, public.clinical_references to authenticated;
grant select on public.topics, public.topic_sections, public.topic_references, public.content_reviews to authenticated;
grant insert, update on public.clinical_references to authenticated;
grant insert, update, delete on public.topic_sections, public.topic_references to authenticated;

create policy specialties_read on public.specialties for select to authenticated using (true);
create policy content_categories_read on public.content_categories for select to authenticated using (true);

create policy topics_select on public.topics for select to authenticated using (
  status = 'published'
  or (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);

create policy topic_sections_select on public.topic_sections for select to authenticated using (
  exists (
    select 1 from public.topics t
    where t.id = topic_sections.topic_id
      and (
        t.status = 'published'
        or (select private.has_permission('content.edit'))
        or (select private.has_permission('content.approve'))
      )
  )
);

-- Editors can modify sections only while a topic is in draft/submitted state.
create policy topic_sections_editor_insert on public.topic_sections for insert to authenticated
with check (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_sections.topic_id and t.status in ('draft', 'submitted')
  )
);

create policy topic_sections_editor_update on public.topic_sections for update to authenticated
using (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_sections.topic_id and t.status in ('draft', 'submitted')
  )
)
with check (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_sections.topic_id and t.status in ('draft', 'submitted')
  )
);

create policy topic_sections_editor_delete on public.topic_sections for delete to authenticated
using (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_sections.topic_id and t.status in ('draft', 'submitted')
  )
);

create policy clinical_references_select on public.clinical_references for select to authenticated using (true);
create policy clinical_references_editor_insert on public.clinical_references for insert to authenticated
  with check ((select private.has_permission('content.edit')));
create policy clinical_references_editor_update on public.clinical_references for update to authenticated
  using ((select private.has_permission('content.edit')))
  with check ((select private.has_permission('content.edit')));

create policy topic_references_select on public.topic_references for select to authenticated using (
  exists (
    select 1 from public.topics t
    where t.id = topic_references.topic_id
      and (
        t.status = 'published'
        or (select private.has_permission('content.edit'))
        or (select private.has_permission('content.approve'))
      )
  )
);

create policy topic_references_editor_write on public.topic_references for insert to authenticated
with check (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_references.topic_id and t.status in ('draft', 'submitted')
  )
);

create policy topic_references_editor_delete on public.topic_references for delete to authenticated
using (
  (select private.has_permission('content.edit'))
  and exists (
    select 1 from public.topics t
    where t.id = topic_references.topic_id and t.status in ('draft', 'submitted')
  )
);

create policy content_reviews_select on public.content_reviews for select to authenticated using (
  (select private.has_permission('content.edit'))
  or (select private.has_permission('content.approve'))
);

-- ---------------------------------------------------------------------------
-- Editorial workflow RPCs (private SECURITY DEFINER + public wrappers)
-- ---------------------------------------------------------------------------
create or replace function private.editor_create_topic(
  p_category_id uuid,
  p_slug text,
  p_title text,
  p_summary text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_specialty_id uuid;
  v_topic_id uuid;
begin
  if not private.has_permission('content.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select specialty_id into v_specialty_id
  from public.content_categories
  where id = p_category_id;

  if not found then
    raise exception 'category not found' using errcode = '22023';
  end if;

  insert into public.topics (specialty_id, category_id, slug, title, summary, status, author_id)
  values (v_specialty_id, p_category_id, lower(trim(p_slug)), trim(p_title), trim(p_summary), 'draft', uid)
  returning id into v_topic_id;

  insert into public.content_reviews (topic_id, version, from_status, to_status, actor_id, note)
  values (v_topic_id, 1, 'new', 'draft', uid, 'Draft created');

  perform private.log_audit('topic.created', 'topic', v_topic_id::text, jsonb_build_object('slug', lower(trim(p_slug))));
  return v_topic_id;
end;
$$;

create or replace function private.editor_submit_topic(
  p_topic_id uuid,
  p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_status text;
  v_version integer;
  v_sections integer;
  v_refs integer;
begin
  if not private.has_permission('content.edit') then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select status, current_version into v_status, v_version
  from public.topics where id = p_topic_id for update;

  if not found then
    raise exception 'topic not found' using errcode = 'P0002';
  end if;
  if v_status <> 'draft' then
    raise exception 'only draft topics can be submitted' using errcode = '22023';
  end if;

  select count(*) into v_sections from public.topic_sections where topic_id = p_topic_id and mode = 'clinical';
  select count(*) into v_refs from public.topic_references where topic_id = p_topic_id;

  if v_sections < 1 then
    raise exception 'at least one clinical section is required before submission' using errcode = '22023';
  end if;
  if v_refs < 1 then
    raise exception 'at least one cited reference is required before submission' using errcode = '22023';
  end if;

  update public.topics set status = 'submitted' where id = p_topic_id;
  insert into public.content_reviews (topic_id, version, from_status, to_status, actor_id, note)
  values (p_topic_id, v_version, v_status, 'submitted', uid, nullif(trim(coalesce(p_note, '')), ''));

  perform private.log_audit('topic.submitted', 'topic', p_topic_id::text, jsonb_build_object('version', v_version));
end;
$$;

create or replace function private.editor_review_topic(
  p_topic_id uuid,
  p_to_status text,
  p_note text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_status text;
  v_version integer;
  v_sections integer;
  v_refs integer;
begin
  if not private.has_permission('content.approve') then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if p_to_status not in ('draft', 'approved', 'published', 'archived') then
    raise exception 'invalid target status' using errcode = '22023';
  end if;

  select status, current_version into v_status, v_version
  from public.topics where id = p_topic_id for update;

  if not found then
    raise exception 'topic not found' using errcode = 'P0002';
  end if;

  if p_to_status in ('approved', 'published') then
    if v_status not in ('submitted', 'approved') then
      raise exception 'topic must be submitted before approval or publication' using errcode = '22023';
    end if;
    select count(*) into v_sections from public.topic_sections where topic_id = p_topic_id and mode = 'clinical';
    select count(*) into v_refs from public.topic_references where topic_id = p_topic_id;
    if v_sections < 1 or v_refs < 1 then
      raise exception 'cannot publish topic without clinical sections and references' using errcode = '22023';
    end if;
  end if;

  update public.topics
  set
    status = p_to_status,
    reviewer_id = case when p_to_status in ('approved', 'published', 'draft') then uid else reviewer_id end,
    approved_at = case when p_to_status in ('approved', 'published') then coalesce(approved_at, now()) else approved_at end,
    published_at = case when p_to_status = 'published' then now() else published_at end,
    next_review_at = case when p_to_status = 'published' then now() + interval '1 year' else next_review_at end
  where id = p_topic_id;

  insert into public.content_reviews (topic_id, version, from_status, to_status, actor_id, note)
  values (p_topic_id, v_version, v_status, p_to_status, uid, nullif(trim(coalesce(p_note, '')), ''));

  perform private.log_audit(
    'topic.' || p_to_status,
    'topic',
    p_topic_id::text,
    jsonb_build_object('from_status', v_status, 'version', v_version)
  );
end;
$$;

create or replace function public.editor_create_topic(
  p_category_id uuid,
  p_slug text,
  p_title text,
  p_summary text
) returns uuid
language sql security invoker set search_path = ''
as $$
  select private.editor_create_topic(p_category_id, p_slug, p_title, p_summary);
$$;

create or replace function public.editor_submit_topic(p_topic_id uuid, p_note text default null)
returns void language sql security invoker set search_path = ''
as $$
  select private.editor_submit_topic(p_topic_id, p_note);
$$;

create or replace function public.editor_review_topic(p_topic_id uuid, p_to_status text, p_note text default null)
returns void language sql security invoker set search_path = ''
as $$
  select private.editor_review_topic(p_topic_id, p_to_status, p_note);
$$;

revoke all on function private.editor_create_topic(uuid, text, text, text),
  private.editor_submit_topic(uuid, text),
  private.editor_review_topic(uuid, text, text),
  public.editor_create_topic(uuid, text, text, text),
  public.editor_submit_topic(uuid, text),
  public.editor_review_topic(uuid, text, text) from public, anon;

grant execute on function private.editor_create_topic(uuid, text, text, text),
  private.editor_submit_topic(uuid, text),
  private.editor_review_topic(uuid, text, text),
  public.editor_create_topic(uuid, text, text, text),
  public.editor_submit_topic(uuid, text),
  public.editor_review_topic(uuid, text, text) to authenticated;
