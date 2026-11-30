# MEDIQ — Security & Privacy Design

**Compliance Targets:** Indian Digital Personal Data Protection (DPDP) Act 2023 & DPDP Rules 2025; clinical privacy-by-design ([MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Part 15)  
**Policy Matrix:** [rls-matrix.md](rls-matrix.md)

---

## 1. Security Architecture & Trust Boundaries

1. **Zero Secret Exposure ([ADR-004](architecture-decisions.md)):**
   - Only `NEXT_PUBLIC_SUPABASE_URL` and the **publishable** key (`sb_publishable_...`) ship to the browser ([env.ts](../apps/web/src/lib/env.ts)).
   - `parsePublicEnv()` rejects any `sb_secret_` or `service_role` string at startup.
   - CI enforces a static scan of `apps/web/.next/static` for secret patterns ([.github/workflows/ci.yml](../.github/workflows/ci.yml)).
   - WHO ICD-11 credentials (`ICD_CLIENT_ID`, `ICD_CLIENT_SECRET`) and future LLM API keys stay strictly server-side (`import "server-only"`).

2. **Authentication & Session Assurance:**
   - Session verification uses `supabase.auth.getClaims()` (asymmetric JWT verification) inside [auth.ts](../apps/web/src/lib/auth.ts) and [proxy.ts](../apps/web/src/lib/supabase/proxy.ts).
   - Minimum password length: `10` characters ([auth/actions.ts](../apps/web/src/app/auth/actions.ts), [supabase/config.jsonc](../supabase/config.jsonc)).
   - Open-redirect protection restricts `next` targets to `/app*` or `/onboarding`.
   - Privileged permissions (`faculty_editor`, `organization_admin`, `platform_admin`) require `aal = 'aal2'` (TOTP MFA) verified inside `private.has_permission()`.

3. **Database Row Level Security (RLS):**
   - `anon` has zero table or function privileges.
   - Event trigger `mediq_enforce_rls` automatically switches RLS on for every newly created table in `public`.
   - All `SECURITY DEFINER` helpers reside in the unexposed `private` schema with `set search_path = ''`, explicit `auth.uid()` checks, and revoked `PUBLIC`/`anon` execute grants.
   - **Strict privacy wall:** Platform administrators CANNOT read users' private `notes`, `bookmarks`, or future `clinical_cases` / `ai_sessions`.

4. **Transport, Browser & API Hardening:**
   - Security headers in [next.config.ts](../apps/web/next.config.ts): strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, and `Cache-Control: private, no-store` on `/app/*`, `/admin/*`, `/onboarding/*`, `/auth/*`, and `/api/*`.
   - Sliding-window API rate limiter ([rate-limit.ts](../apps/web/src/lib/security/rate-limit.ts)) returning HTTP `429` (`rate_limited`) with `Retry-After` and `X-RateLimit-*` headers on clinical AI, Viva, Pharmacology safety checker, Search, WHO ICD proxy, and DPDP data export endpoints.
   - Service worker ([sw.ts](../apps/web/src/app/sw.ts)) forces `NetworkOnly` for `/app`, `/admin`, `/onboarding`, `/auth`, `/api`, `*.supabase.*`, RSC requests, and document navigations.
   - Sign-out ([sign-out/route.ts](../apps/web/src/app/auth/sign-out/route.ts)) clears runtime Cache Storage, `sessionStorage`, and emits `Clear-Site-Data: "cache", "storage"`.

---

## 2. Privacy by Design & DPDP Controls

1. **Data Minimisation & No Identifiable Patient Data:**
   - Onboarding collects only professional profile metadata and explicit `privacy_notice` + `no_patient_identifiers` consents stored append-only in `public.consents`.
   - Case intake forms and notes carry explicit warnings against entering patient names, addresses, phone numbers, or hospital MRNs.
   - Before any Phase 3 external AI call, `mediq-intelligence` runs a server-side de-identification / PII gate ([ADR-008](architecture-decisions.md)) and blocks or redacts direct identifiers.
2. **Data Residency:** Primary Supabase PostgreSQL database is hosted in Mumbai (`ap-south-1`, [ADR-009](architecture-decisions.md)).
3. **Data-Subject Rights (Implemented in M1):**
   - **Right of Access / Export:** `GET /api/v1/me/export` returns the user's RLS-scoped profile, roles, consents, notes, bookmarks, data requests, and activity log as JSON and records an audited `export` request.
   - **Right of Erasure:** `public.create_data_request('erasure', reason)` creates an idempotent erasure request (`public.data_requests`). Admin resolution workflow (`/admin/users` or `/admin/requests`) tracks completion.
4. **Operational Logging Hygiene:** `audit_events.metadata` must never store clinical notes, case text, or PII payloads.

---

## 3. Security & Privacy Pre-Pilot Gate

- Final privacy notice ([privacy/page.tsx](../apps/web/src/app/privacy/page.tsx)) reviewed by Indian privacy counsel under DPDP Act 2023 & Rules 2025.
- Production email sender (Resend/Brevo) configured so account lifecycle & erasure notifications reach non-team users.
- Paid Supabase plan with native PITR backups enabled (replacing development Free-tier `pg_dump` limits) before non-synthetic user data is permitted.
- Third-party LLM DPAs / zero-retention configurations verified prior to Phase 3 launch.
