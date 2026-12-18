-- Pathway editorial column grants & RLS isolation checks.
-- Runs after 008_eval_and_hardening.sql.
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

select pg_temp.as_anon();
select pg_temp.ok(pg_temp.fails($$update public.clinical_pathways set linked_icd_entities = '[]'::jsonb where slug = 'lithium-toxicity'$$),
  'anon cannot update clinical_pathways');

-- Resident B gets 0 rows updated under RLS (no permission to edit pathways).
select pg_temp.as_user(:B);
update public.clinical_pathways set linked_icd_entities = '[]'::jsonb where slug = 'lithium-toxicity';
select pg_temp.as_admin();
select pg_temp.ok(
  (select jsonb_array_length(linked_icd_entities) > 0 from public.clinical_pathways where slug = 'lithium-toxicity'),
  'resident cannot modify clinical_pathways');

-- Faculty editor A without MFA (aal1) gets 0 rows updated under RLS.
select pg_temp.as_user(:A, 'aal1');
update public.clinical_pathways set linked_icd_entities = '[]'::jsonb where slug = 'lithium-toxicity';
select pg_temp.as_admin();
select pg_temp.ok(
  (select jsonb_array_length(linked_icd_entities) > 0 from public.clinical_pathways where slug = 'lithium-toxicity'),
  'faculty_editor without MFA (aal1) cannot modify pathway details');

select pg_temp.as_user(:A, 'aal2');
select pg_temp.ok(pg_temp.fails($$update public.clinical_pathways set status = 'draft' where slug = 'lithium-toxicity'$$),
  'faculty_editor cannot bypass review RPC to change pathway status directly');

-- Updating an already-published pathway (NMS published in 006) affects 0 rows under RLS.
update public.clinical_pathways
set linked_icd_entities = '[]'::jsonb
where slug = 'neuroleptic-malignant-syndrome';
select pg_temp.ok(
  (select jsonb_array_length(linked_icd_entities) > 0 from public.clinical_pathways where slug = 'neuroleptic-malignant-syndrome'),
  'published pathway remains immutable to direct editor updates');

-- Updating a submitted pathway succeeds with MFA (aal2) and persists verified ICD/references.
update public.clinical_pathways
set
  linked_icd_entities = '[{"code":"NE60","title":"Harmful effects of lithium (WHO ICD-11 verified)"}]'::jsonb,
  references_meta = '[{"title":"EXTRIP Lithium Poisoning Guidelines","publisher":"CJASN","licence":"Clinician attribution verified"}]'::jsonb
where slug = 'lithium-toxicity';

select pg_temp.ok(
  (select (linked_icd_entities->0->>'title') like '%WHO ICD-11 verified%' and (references_meta->0->>'licence') = 'Clinician attribution verified'
   from public.clinical_pathways where slug = 'lithium-toxicity'),
  'faculty_editor (aal2) can verify and update ICD-11 links and references on submitted pathway');

select pg_temp.as_admin();
select pg_temp.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  'every public table still enforces RLS');
\echo 'ALL PATHWAY EDITORIAL GRANT CHECKS PASSED'
