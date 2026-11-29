# MEDIQ — Master Implementation Plan

**Baseline:** [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) and [MEDIQ_Implementation_Brief.md](brief/MEDIQ_Implementation_Brief.md)  
**Working Rules:** [CLAUDE.md](../CLAUDE.md) · **ADRs:** [architecture-decisions.md](architecture-decisions.md)

---

## 1. Current Baseline & Technical Assessment

### 1.1 Existing Stack (Verified in Repository)
- **Workspace:** `pnpm` workspace (`apps/web`). Domain packages (`packages/*`) and dedicated workers (`services/*`) are deferred until module logic justifies extraction ([ADR-001](architecture-decisions.md)).
- **Frontend & PWA:** Next.js `16.4.6` (App Router, `src/proxy.ts`), React `19.3.0`, TypeScript, Tailwind CSS `4.3.3`, Serwist `9.6.0` (`next build && serwist build serwist.config.mjs`). Uses lightweight accessible UI primitives (`apps/web/src/components/ui/`) and React 19 Server Actions with Zod `4.6.7` validation.
- **Database & Auth:** Supabase PostgreSQL 17 (`ap-south-1` Mumbai, project ref `ijsraylifekvnfygtntn`) with `@supabase/ssr` `0.12.7` and `getClaims()` asymmetric JWT verification ([ADR-004](architecture-decisions.md)). Schema lives in `supabase/migrations/` with mandatory RLS and an auto-RLS event trigger (`mediq_enforce_rls`).
- **WHO ICD-11:** Server-only client ([apps/web/src/lib/icd/client.ts](../apps/web/src/lib/icd/client.ts)) supporting OAuth2 client-credentials against `id.who.int` (with test-server fallback when credentials are unset) for release `2026-01`.
- **Deployment & CI:** GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) runs lint, typecheck, Vitest unit tests, production build + client-bundle secret scan, and Postgres 17 RLS isolation tests. Nightly `pg_dump` runs via [db-backup.yml](../.github/workflows/db-backup.yml).

### 1.2 Assessment & Recommended Refinements to Blueprint
1. **Modular Monolith First (keeps Blueprint §14):** Keep domain modules in `apps/web/src/lib/*` (and extract to `packages/*` as shared contracts grow) rather than splitting microservices prematurely.
2. **Server Actions + Versioned `/api/v1` (refines Blueprint §17):** Retain React Server Actions for same-origin progressive forms/mutations, and standardize `/api/v1/*` route handlers with a shared `{ success, data, error, metadata }` envelope (`requestId`, Zod validation, rate-limit hooks) for universal search, exports, ICD/knowledge/clinical endpoints, and async jobs.
3. **Lightweight UI Primitives Over Heavy Client State (refines Blueprint §8):** Current components use Tailwind v4 tokens + accessible native elements + React 19 `useActionState`. Add `react-hook-form` / `@tanstack/react-query` / `zustand` only when multi-step clinical case forms or optimistic client caching genuinely require them.
4. **Offline Safety First (refines Blueprint §12):** Keep private clinical cases, notes, and auth responses strictly `NetworkOnly` ([sw.ts](../apps/web/src/app/sw.ts)). Add IndexedDB/offline caching only for explicitly approved, non-sensitive curated learning material with explicit consent and sync-conflict rules later in Phase 4/5.
5. **macOS + Linux Parity for `test:db`:** Update [supabase/tests/run-local.sh](../supabase/tests/run-local.sh) to detect Homebrew `postgresql@17` binaries in addition to `/usr/lib/postgresql/*/bin`.

---

## 2. Phased Execution Strategy

### Phase 1 Completion (M1 — Foundation Close-out)
- **Goal:** Complete every user-facing and governance foundation slice without non-functional placeholders.
- **Slices:**
  1. **Workspace completeness:** Note editing (`updateNote`) and full Bookmarks CRUD (`/app/workspace/bookmarks` + reusable bookmark toggle on ICD & Knowledge pages).
  2. **Settings & Preferences:** Add `user_preferences` table + `/app/settings/preferences` (clinical vs academic default view, IST/time display, learning & privacy preferences) alongside Profile, Security (TOTP MFA), and Privacy & Data.
  3. **Admin & DPDP operations:** Add `private.admin_resolve_data_request` RPC + admin pages for user role assignment (`admin_set_role`) and DPDP export/erasure request queue (`/admin/users`, `/admin/requests`) alongside the existing audit log viewer (`/admin`).
  4. **Standardized `/api/v1` contract:** Shared JSON envelope, error mapping, request tracing, and `/api/v1/icd/search` + `/api/v1/me/*` groundwork.
  5. **E2E & Accessibility baseline:** Playwright + `@axe-core/playwright` smoke suite at `390`, `820`, `1366`, and `1920` px in light and dark modes.

### Phase 2 (M2 — ICD-11 Full Service & Psychiatry Knowledge Library)
- **Goal:** Complete WHO ICD-11 tooling and launch the curated, dual-mode Psychiatry Knowledge Library with editorial governance.
- **Slices:**
  1. **ICD-11 Enhancements:** Release/language context, Foundation Component lookup, postcoordination structure & coding validation, WHO Embedded Coding Tool (ECT) integration, and `icd_releases` / `icd_coding_sessions` / `icd_coding_results` tables.
  2. **Knowledge Schema & Governance:** Migrations for `specialties`, `content_categories` (24 Psychiatry areas), `topics`, `topic_sections`, `clinical_references`, `topic_references`, `content_versions`, and `content_reviews` with Postgres full-text search (`tsvector` + GIN) and strict separation of `content.edit` vs `content.approve` (MFA `aal2` required).
  3. **Knowledge Reader & Editorial Queue:** `/app/knowledge` taxonomy browser, `/app/knowledge/[slug]` with Clinical / Academic mode toggle, inline verifiable citations, bookmarking, linked ICD entities, and `/admin/content` editorial review workflow.
  4. **Universal Search Upgrade:** Upgrade `Ctrl/Cmd+K` command bar to search native ICD-11, Knowledge topics, and Workspace notes/bookmarks via deterministic search endpoints before any AI routing.

### Phase 3 (M3 — Clinical Intelligence & Psychiatry Case Solver — P0)
- **Goal:** Deliver the core `"One case. Complete intelligence."` workflow safely.
- **Slices:**
  1. **Clinical Case Schema & Data States:** `clinical_cases`, `case_sections`, `case_findings` (explicit `present` / `absent` / `unknown` / `not_assessed` / `contradictory` states + provenance), `case_differentials`, `case_investigations`, `case_management_plans`, `clinical_documents`, `clinical_pathways`, `pathway_nodes`.
  2. **`mediq-intelligence` AI Gateway:** Model registry (`model_registry`, `model_provider_configs`, `prompt_versions`), provider adapters (OpenAI / Anthropic / Google / open models), PII/de-identification gate ([ADR-008](architecture-decisions.md)), clinical risk classifier, citation resolver, structured-output validator, and audit/usage metering (`ai_sessions`, `ai_runs`, `ai_citations`, `safety_events`, `usage_records`).
  3. **Case Reasoning Workflow:** Structured + free-text psychiatric intake -> finding extraction -> missing-information prompts -> problem representation -> ranked differential (likely vs plausible vs dangerous) -> ICD-11 verification -> formulation -> draft documentation (kept in `draft` until clinician confirmation).
  4. **12 Psychiatry Clinical Pathways:** Specialist-reviewed decision trees (First-episode psychosis through Lithium toxicity) with deterministic red-flag escalation.

### Phase 4 (M4 — Psychiatry Toolkit, Pharmacology & Learning Engine)
- **Goal:** Deterministic clinical tools, medication safety, and postgraduate exam preparation.
- **Slices:**
  1. **Deterministic Tools & Calculators:** Digital MSE, suicide safety-planning support, licensed/verified rating scales (`CIWA-Ar`, `COWS`, `YMRS`, `MADRS`, `HAM-D`, `BPRS`, `PANSS`, `AIMS`, `BARS`, `SAS`, `MoCA`, `MMSE`), and unit-tested calculators (`BMI`, renal/CrCl, corrected calcium, anion gap, ABG, QTc).
  2. **Pharmacology & Medication Safety:** Psychiatry drug monographs (`drugs`, `drug_doses`, `drug_interactions`, `drug_contraindications`, `drug_monitoring`, `drug_references`) and deterministic rule-based interaction/QT/serotonergic engine.
  3. **Learning Engine:** Question banks + MCQs/vignettes, adaptive Viva Examiner with 7-dimension rubric, OSCE/short/long cases, spaced-repetition flashcards (`SM-2`/FSRS), incorrect-question notebook, and learning analytics.

### Phase 5 (M5 — Hardening, Evaluation & Controlled Pilot)
- **Goal:** Security audit, specialist AI evaluation dataset (450+ scenarios), load/PWA/accessibility gates, Indian legal/DPDP/CDSCO review, production hosting/paid Supabase backup verification, and pilot launch (`15–30` residents, `5–10` specialists).

---

## 3. Dependency Graph & Critical Gates

```text
Toolchain + CI Parity (Node 22, pnpm, PG 17)
  └── Phase 1 Close-out (Workspace + Preferences + Admin + /api/v1 + E2E)
        ├── Phase 2A: ICD-11 Persistence + ECT + Universal Search
        └── Phase 2B: Knowledge Schema + Editorial Workflow + FTS
              └── Phase 3: pgvector RAG + mediq-intelligence + Case Solver + 12 Pathways
                    ├── Phase 4A: Deterministic Tools, Scales & Pharmacology Safety
                    └── Phase 4B: Learning Engine (MCQ, Viva, Spaced Revision)
                          └── Phase 5: Clinical Eval Dataset + DPDP/CDSCO Review + Pilot
```

---

## 4. Open Assumptions & Decisions Requiring Product-Owner Input

1. **Live Auth & Email Configuration:** Confirm Supabase Auth URL configuration, minimum password length (10), and Vercel `NEXT_PUBLIC_SUPABASE_*` overrides (if any) match `ijsraylifekvnfygtntn`.
2. **WHO ICD-11 Licensing & ECT:** Confirm whether WHO Embedded Coding Tool (ECT) deployment aligns with WHO's current licence/terms and whether self-hosted ICD Docker container ([ADR-007](architecture-decisions.md)) is needed before Phase 3.
3. **AI Provider Accounts & Data Residency:** Confirm approved LLM providers with zero-data-retention / DPA terms compatible with Indian DPDP Act 2023 before Phase 3 begins.
4. **Rating Scale Licensing:** Obtain/confirm copyright permissions for `MMSE`, `MoCA`, `PANSS`, etc., before shipping those instruments in Phase 4 (ship open/public-domain scales first if licensing is pending).
5. **Email Sender & Legal Notice:** Provision Resend/Brevo SMTP for non-team sign-ups and finalize counsel-reviewed [privacy/page.tsx](../apps/web/src/app/privacy/page.tsx) before any external users are invited.
