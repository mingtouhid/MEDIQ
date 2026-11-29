# MEDIQ — Development Roadmap

**Synchronized with:** [roadmap.md](roadmap.md) and [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Part 16 & 21

---

## Release Milestones Overview

| Release / Phase | Target Scope | Current Status | Exit Gate |
| --- | --- | --- | --- |
| **v0.1 — Phase 1: Foundation** | Next.js PWA shell, Supabase Auth, RBAC + MFA (`aal2`), RLS, audit log, DPDP export/erasure, workspace notes/bookmarks, preferences, CI | **In Progress (~85%)** | RLS suite 100%, axe clean at 4 widths, E2E smoke green, admin & workspace complete |
| **v0.2 — Phase 2: ICD-11 & Knowledge** | WHO ICD-11 search/entity/ECT/postcoordination/coding sessions, universal search, 24 Psychiatry categories, Clinical/Academic reader, editorial approval workflow | **Started (~20%: WHO ICD search + entity view live)** | ICD test set >= 98%, editorial approval & citations enforced |
| **v0.3 — Phase 3: Clinical AI (P0)** | Psychiatry case intake, finding states + provenance, `mediq-intelligence` gateway, model registry, pgvector RAG, differential/formulation, 12 pathways, doc drafts | **Not Started (UI finding-state chip only)** | Specialist eval passed on 450-case set, 100% critical red-flag sensitivity on test set |
| **v0.4 — Phase 4A: Psychiatry Toolkit & Drugs** | Digital MSE, suicide safety plan, licensed scales (`CIWA-Ar`, `COWS`, `YMRS`, `MADRS`, etc.), calculators (`QTc`, `BMI`, `CrCl`, etc.), drug monographs, interaction/safety engine | **Not Started** | 100% deterministic unit-test pass, scale licences verified |
| **v0.5 — Phase 4B: Learning Engine** | Question-bank governance, MCQs/vignettes, adaptive Viva simulator (7-part rubric), OSCE, flashcards/spaced repetition, analytics | **Not Started** | End-to-end MCQ/viva flows verified, content reviewed |
| **v1.0 — Phase 5: Hardening & Pilot** | Security/load/PWA/accessibility audit, DPDP/CDSCO legal review, backup/restore drills, pilot (`15–30` residents, `5–10` specialists) | **Not Started** | Zero unresolved critical security/safety blockers |

---

## Detailed Backlog From Current State

### Immediate Sprint 1 — Close Out Phase 1 Foundation
1. **Local Toolchain & Baseline Checks:** Verify `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:db` locally on macOS (`node@22`, `pnpm`, `postgresql@17`).
2. **Workspace Completeness:** Add note editing (`updateNote`) and Bookmarks CRUD (`/app/workspace/bookmarks` + reusable bookmark button on ICD-11 entity pages).
3. **User Preferences:** Add `public.user_preferences` migration + RLS tests + `/app/settings/preferences` tab.
4. **Admin Operations & DPDP Processing:** Add `public.admin_resolve_data_request` migration + `/admin/users` (role assignment via `admin_set_role`) and DPDP request queue UI.
5. **Standard `/api/v1` Helpers & Playwright/Axe Suite:** Shared API envelope helpers and automated responsive/accessibility E2E tests at `390`, `820`, `1366`, and `1920` px (light + dark).

### Sprint 2 — Advance Phase 2 (ICD-11 & Knowledge Library)
1. **ICD-11 Persistence & Coding Sessions:** Add `icd_releases`, `icd_coding_sessions`, `icd_coding_results` tables + RLS tests, release/language switching, structured postcoordination, and WHO Embedded Coding Tool (ECT) spike.
2. **Universal Command Bar Search:** Connect `Ctrl/Cmd+K` to native `/api/v1/search` across ICD-11, workspace notes/bookmarks, and knowledge topics.
3. **Knowledge Library Core:** Schema (`specialties`, `content_categories`, `topics`, `topic_sections`, `clinical_references`, `topic_references`, `content_versions`, `content_reviews` with Postgres FTS), `/app/knowledge` + `/app/knowledge/[slug]` (Clinical/Academic toggle), and `/admin/content` editorial review workflow (`content.edit` vs `content.approve`).

### Subsequent Phases
- **Phase 3 (Weeks 11–16 equivalent):** `mediq-intelligence` gateway + `pgvector` RAG + Case Solver + 12 Psychiatry Pathways + Documentation Drafts.
- **Phase 4 (Weeks 17–20 equivalent):** Deterministic Scales/Calculators + Pharmacology Safety + Learning Engine.
- **Phase 5 (Weeks 21–24 equivalent):** Hardening, Clinical Eval Dataset, Regulatory/Legal Gate, Controlled Pilot.
