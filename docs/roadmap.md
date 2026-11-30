# Roadmap

| Milestone | Weeks | Scope | Gate |
| --- | --- | --- | --- |
| M1 Foundation (v0.1) | 1–4 | Auth, roles, RLS, responsive PWA shell, audit, workspace notes, CI | RLS suite 100%, axe clean at 4 widths |
| M2 ICD + knowledge (v0.2) | 5–9 | WHO ICD-API + ECT, topic library, editorial workflow | ICD test set ≥ 98% |
| M3 Clinical AI (v0.3) | 10–16 | Case intake, findings states, AI gateway, citations, pathways, drafts | Specialist evaluation, zero critical failures |
| M4 Tools + learning (v0.5) | 17–21 | MSE, scales, calculators, drugs, MCQ, viva, revision | Scoring tests 100% |
| M5 Hardening + pilot (v1.0) | 22–26 | Security, load, accessibility, pilot | Release gate |

## M5 Hardening & Pilot Readiness (implemented)
- [x] Browser/PWA security hardening (`Content-Security-Policy`, `Cross-Origin-Opener-Policy`, `X-DNS-Prefetch-Control: off`, explicit `Cache-Control: private, no-store` across `/app/*`, `/admin/*`, `/onboarding/*`, `/auth/*`, `/api/*`)
- [x] Sliding-window API rate limiting (`rate-limit.ts`) returning structured HTTP `429` + `Retry-After` across AI, Viva, Search, ICD, Drug Safety, and DPDP export endpoints
- [x] `public.eval_runs` MFA (`aal2`) ledger (`20261130120000_eval_and_hardening.sql`), `008_eval_and_hardening.sql` (13 systemic schema/RLS/SECURITY DEFINER checks), and interactive `/admin/eval` console executing real MEDIQ engines across 6 safety/clinical domains
- [x] Automated Postgres 17 two-cluster backup & restore parity drill ([verify-backup-restore.sh](../supabase/tests/verify-backup-restore.sh), `pnpm test:backup`)
- [x] Updated `/privacy` DPDP notice and pilot operations runbook ([OPERATIONS_AND_PILOT.md](OPERATIONS_AND_PILOT.md))
- [ ] Pre-pilot external approvals: Indian privacy counsel sign-off, production SMTP sender (Resend/Brevo), Supabase PITR plan upgrade, leaked-password breach setting, institution PANSS/MoCA/MMSE licences, and commercial AI BAA/DPA

## M4 Tools, Pharmacology & Learning (core implemented)
- [x] Psychiatry Drug Monographs across all 10 Blueprint categories + curated pairwise & multi-drug deterministic Medication Safety Engine (`/app/drugs`, `/app/drugs/checker`, `/admin/drugs`)
- [x] Digital MSE, Collaborative Suicide Safety Plan, 9 tested deterministic Medical Calculators (`/app/tools/calculators`), 9 open interactive Rating Scales (`CIWA-Ar`, `COWS`, `YMRS`, `MADRS`, `HAM-D 17`, `BPRS-18`, `AIMS`, `BARS`, `SAS`), and copyright-protected score tracking (`PANSS`, `MoCA`, `MMSE`)
- [x] Postgraduate Learning Engine (`/app/learn`): server-graded MCQ/vignette bank (`submit_mcq_attempt` hiding answer keys pre-attempt), Incorrect-Question Notebook, SM-2 Spaced Repetition flashcards, Adaptive Viva/OSCE/Short-Long Case Simulator via `mediq-intelligence` (`viva_examine`), and topic study analytics
- [ ] Institutional sign-off on copyrighted scale licences (PANSS, MoCA, MMSE) prior to full item enablement

## M3 Clinical AI (core implemented)
- [x] Clinical Case Schema (`clinical_cases`, `case_findings` 5-state + provenance, `case_differentials`, `case_investigations`, `case_management_plans`, `clinical_documents` draft-first invariant) + 26 RLS isolation checks
- [x] ADR-008 De-identification / PII Stripping Gate & Layer 1 Deterministic Clinical Safety Rules Engine (`evaluateClinicalRules`)
- [x] `mediq-intelligence` AI Gateway (`model_registry`, `prompt_versions`, OpenAI/Anthropic/Google/Open-compatible adapters, high-risk no-silent-downgrade router, citation verifier, `ai_runs` + `safety_events`)
- [x] Curated `knowledge_chunks` RAG (`pgvector` + Postgres FTS auto-synced strictly on topic/pathway publish)
- [x] 12 Psychiatry Clinical Pathways seeded in editorial queue (`submitted`) with interactive decision-branch viewer (`/app/clinical/pathways`) and MFA approval studio (`/admin/pathways`)
- [x] Platform Admin AI & Safety console (`/admin/ai`)
- [ ] Specialist peer-review & publication of initial Knowledge topics and 12 Pathways in Editorial Studio (`/admin/content`, `/admin/pathways`)
- [ ] Specialist evaluation against 450-scenario evaluation dataset (M3/M5 gate)

## M1 remaining
- [x] Connect a Supabase project (live, Mumbai) and deploy (https://mediq-epk8.vercel.app)
- [x] MFA (TOTP) enrolment and step-up screen for privileged roles
- [x] Profile editing, preferences, and data export/erasure request
- [x] Workspace notes editing, bookmarks CRUD, and admin users/roles + data-request processing UI
- [ ] First real sign-up → onboarding → notes, end to end
- [ ] Own email sender (Resend/Brevo) so non-team addresses get sign-up emails
- [ ] Playwright end-to-end smoke tests in CI
- [ ] Final privacy notice (counsel review)

## M2 ICD + knowledge (in progress → core complete)
- [x] ICD-11 search, MMS entity pages, Foundation Component viewer, diagnostic requirements & postcoordination axes (WHO API, release 2026-01 + 2025-01 / 2024-01)
- [x] Official WHO API credentials configured on the host (server-side env); live site uses id.who.int (check: /api/v1/health)
- [x] WHO Embedded Coding Tool (`/app/icd/coding-tool` via server-side `/api/v1/icd/ect` proxy), WHO `codeinfo` validation, and owner-only coding sessions (`/app/icd/sessions`)
- [x] Universal `/api/v1/search` across sections, notes, bookmarks, published knowledge topics, and ICD-11
- [x] Knowledge library schema (24 Psychiatry categories, citations, FTS, linked ICD-11 entities), clinical/academic topic reader, and MFA-gated editorial review + revision queue
- [ ] Author and publish initial specialist-reviewed Psychiatry topics in editorial studio (`/admin/content`)
