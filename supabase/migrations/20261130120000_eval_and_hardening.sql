-- Phase 5: Clinical & AI Evaluation Runs ledger and audit trigger.
-- Enables server-backed verification benchmarks for M5 Pilot Readiness.

create table public.eval_runs (
  id uuid primary key default gen_random_uuid(),
  triggered_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  suite_name text not null check (char_length(suite_name) between 3 and 120),
  environment text not null default 'production' check (environment in ('local', 'preview', 'staging', 'production')),
  scenario_count int not null check (scenario_count > 0),
  pass_count int not null check (pass_count >= 0 and pass_count <= scenario_count),
  critical_failures int not null default 0 check (critical_failures >= 0),
  domain_metrics jsonb not null default '{}'::jsonb,
  duration_ms int not null default 0 check (duration_ms >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index eval_runs_created_idx on public.eval_runs (created_at desc);

alter table public.eval_runs enable row level security;

-- Only MFA-verified (aal2) platform admins or faculty editors may inspect or record eval runs.
create policy eval_runs_read on public.eval_runs
  for select to authenticated
  using (
    (select private.has_permission('ai.manage'))
    or (select private.has_permission('content.approve'))
  );

create policy eval_runs_insert on public.eval_runs
  for insert to authenticated
  with check (
    triggered_by = (select auth.uid())
    and (
      (select private.has_permission('ai.manage'))
      or (select private.has_permission('content.approve'))
    )
  );

revoke all on public.eval_runs from public, anon;
grant select, insert on public.eval_runs to authenticated;

create or replace function private.audit_eval_run_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_audit(
    'eval.run_recorded',
    'eval_run',
    new.id::text,
    jsonb_build_object(
      'suite_name', new.suite_name,
      'environment', new.environment,
      'scenario_count', new.scenario_count,
      'pass_count', new.pass_count,
      'critical_failures', new.critical_failures
    )
  );
  return new;
end;
$$;

create trigger eval_runs_audit_insert
  after insert on public.eval_runs
  for each row execute function private.audit_eval_run_insert();
