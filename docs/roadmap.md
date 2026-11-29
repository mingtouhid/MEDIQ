# Roadmap

| Milestone | Weeks | Scope | Gate |
| --- | --- | --- | --- |
| M1 Foundation (v0.1) | 1–4 | Auth, roles, RLS, responsive PWA shell, audit, workspace notes, CI | RLS suite 100%, axe clean at 4 widths |
| M2 ICD + knowledge (v0.2) | 5–9 | WHO ICD-API + ECT, topic library, editorial workflow | ICD test set ≥ 98% |
| M3 Clinical AI (v0.3) | 10–16 | Case intake, findings states, AI gateway, citations, pathways, drafts | Specialist evaluation, zero critical failures |
| M4 Tools + learning (v0.5) | 17–21 | MSE, scales, calculators, drugs, MCQ, viva, revision | Scoring tests 100% |
| M5 Hardening + pilot (v1.0) | 22–26 | Security, load, accessibility, pilot | Release gate |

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
