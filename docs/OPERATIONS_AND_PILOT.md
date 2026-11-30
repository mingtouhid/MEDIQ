# MEDIQ — Operations, Backup/Recovery & Pilot Launch Runbook

**Phase:** M5 Hardening & Pilot Readiness  
**Reference Blueprint:** [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Parts 15–19  
**Security & Policy Baseline:** [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) · [rls-matrix.md](rls-matrix.md)

---

## 1. Pre-Pilot Release Gate Checklist

| Gate | Implementation / Verification | Status |
| --- | --- | --- |
| Browser & transport headers | `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`, `Cross-Origin-Opener-Policy`, `X-DNS-Prefetch-Control: off` in [next.config.ts](../apps/web/next.config.ts) | Implemented & build-verified |
| Private-route cache isolation | `Cache-Control: private, no-store` on `/app/*`, `/admin/*`, `/onboarding/*`, `/auth/*`, `/api/*` + Serwist `NetworkOnly` in [sw.ts](../apps/web/src/app/sw.ts) + `Clear-Site-Data` on sign-out | Implemented |
| API abuse & quota throttling | Sliding-window rate limiter (`rate-limit.ts`) returning HTTP `429` (`rate_limited`) with `Retry-After` and `X-RateLimit-*` across AI workflows, Viva turns, Case creation, Pharmacology Safety Checker, Global Search, WHO ICD proxy, and DPDP Export | Implemented & unit-tested |
| Database RLS & SECURITY DEFINER invariants | `supabase/tests/001..008` (152 SQL checks) verify `rowsecurity = true` on every `public` table, zero `SECURITY DEFINER` in `public`, explicit `search_path = ''` in `private`, and MFA `aal2` gating on `eval_runs` | Verified on Postgres 17 |
| Clinical & AI safety evaluation suite | `runMediqEvaluationSuite()` (`eval.test.ts` + `/admin/eval` console -> `public.eval_runs`) across clinical red flags, ICD-11, pharmacology safety, calculators/scales/SM-2, ADR-008 de-identification, model routing & rate limits | Verified (100% pass, 0 critical failures) |
| Logical backup & clean restore parity | Automated dump-to-restore verification (`pnpm test:backup`) exercising `pg_dump` -> clean Postgres 17 `pg_restore` + re-applying full `001..008` RLS test suite | Verified locally on Postgres 17 |
| Hosting secret-leak guard | Build output static scan verifies zero `sb_secret_` / `service_role` tokens in `apps/web/.next/static` | Verified cleanly |
| **External / Non-Code Pre-Pilot Gates** | 1) Indian privacy counsel sign-off on `/privacy` (DPDP Act 2023 / Rules 2025)<br>2) Custom production transactional email SMTP (Resend/Brevo)<br>3) Upgrade Supabase Free plan to Pro with PITR enabled before real user data<br>4) Enable Supabase Auth leaked-password protection (`auth_leaked_password_protection`)<br>5) Commercial LLM DPA / zero-retention agreements & institution PANSS/MoCA/MMSE licences | **Required operational sign-offs prior to non-synthetic cohort launch** |

---

## 2. Nightly Backup, Anti-Pause Keepalive & Tested Disaster Recovery Procedure

Nightly logical backups run via [.github/workflows/db-backup.yml](../.github/workflows/db-backup.yml) (`02:00 IST` / `20:30 UTC`) using either `SUPABASE_DB_URL` (`pg_dump` custom archive verified with `pg_restore --list` + SHA-256 checksums) or `SUPABASE_ACCESS_TOKEN` (`supabase db dump`), uploading private workflow artifacts retained for 7 days.

To additionally prevent Supabase Free-tier auto-pausing after 7 days of inactivity, [.github/workflows/supabase-keepalive.yml](../.github/workflows/supabase-keepalive.yml) pings Supabase Auth (`/auth/v1/health`) + PostgREST/Postgres (`/rest/v1/topics?limit=0`) every 3 days (and executes `select now()` directly via `psql` when `SUPABASE_DB_URL` is configured).

### Verified Recovery Gotcha (Caught by `verify-backup-restore.sh`)
Because `pg_dump --schema=public --schema=private` excludes triggers attached to Supabase's `auth.users` table and cluster-wide `EVENT TRIGGER` definitions, **restoring into a fresh database MUST re-attach two database hooks immediately after `pg_restore`**:

```sql
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

drop event trigger if exists mediq_enforce_rls;
create event trigger mediq_enforce_rls on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.enforce_rls_on_new_tables();
```

Run the automated two-cluster verification locally at any time (requires PostgreSQL 17 binaries):

```bash
pnpm test:backup
```

---

## 3. Pilot Monitoring & Security Operations Queries

Platform administrators (`platform_admin` with `aal2` MFA) can inspect telemetry inside `/admin`, `/admin/ai`, and `/admin/eval`, or run read-only operational checks:

- **AI gateway cost & error latency check:** inspect `/admin/ai` (`ai_runs` last 100 executions, provider status, and `safety_events` open queue — redactions, stripped citations, ungrounded percentages).
- **Supabase Security Advisor note:** `public.rls_auto_enable` (built-in Supabase template helper) and `auth_leaked_password_protection` (Dashboard Auth setting) should be toggled in the Supabase Dashboard before pilot cohort onboarding.
- **Incident response triage:**
  1. **Suspected AI provider outage / downgrade alert:** verify `/admin/ai` and switch default high-acuity model cleanly to an already-approved `approved_clinical` peer (`admin_set_default_clinical_model`). Never enable low-risk fallback in `case_analyse`, `case_differential`, or `case_formulation`.
  2. **Suspected PII leak / redaction spike:** inspect redacted event summaries in `public.safety_events` (`event_type = 'pii_redacted'`); `audit_events` and `safety_events` store counts/categories only, never raw patient strings.
  3. **DPDP access / erasure SLA:** inspect pending items in `/admin/requests`, export or anonymise account data via `admin_resolve_data_request`, and verify completion entry in `/admin` audit log.
