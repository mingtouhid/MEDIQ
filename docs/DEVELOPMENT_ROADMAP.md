# MEDIQ — Development Roadmap

**Synchronized with:** [roadmap.md](roadmap.md) and [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Part 16 & 21

---

## Release Milestones Overview

| Release / Phase | Target Scope | Current Status | Exit Gate |
| --- | --- | --- | --- |
| **v0.1 — Phase 1: Foundation** | Next.js PWA shell, Supabase Auth, RBAC + MFA (`aal2`), RLS, audit log, DPDP export/erasure, workspace notes/bookmarks, preferences, CI | **Core Implemented (awaiting first live sign-up, SMTP & counsel sign-off)** | RLS suite 100%, axe clean at 4 widths, E2E smoke green, admin & workspace complete |
| **v0.2 — Phase 2: ICD-11 & Knowledge** | WHO ICD-11 search/entity/ECT/postcoordination/coding sessions, universal search, 24 Psychiatry categories, Clinical/Academic reader, editorial approval workflow | **Core Implemented (awaiting topic authoring & publication)** | ICD test set >= 98%, editorial approval & citations enforced |
| **v0.3 — Phase 3: Clinical AI (P0)** | Psychiatry case intake, finding states + provenance, `mediq-intelligence` gateway, model registry, pgvector RAG, differential/formulation, 12 pathways, doc drafts | **Core Implemented (awaiting pathway sign-off & 450-scenario eval)** | Specialist eval passed on 450-case set, 100% critical red-flag sensitivity on test set |
| **v0.4 — Phase 4A: Psychiatry Toolkit & Drugs** | Digital MSE, suicide safety plan, licensed scales (`CIWA-Ar`, `COWS`, `YMRS`, `MADRS`, etc.), calculators (`QTc`, `BMI`, `CrCl`, etc.), drug monographs, interaction/safety engine | **Core Implemented (awaiting PANSS/MoCA/MMSE licences)** | 100% deterministic unit-test pass, scale licences verified |
| **v0.5 — Phase 4B: Learning Engine** | Question-bank governance, MCQs/vignettes, adaptive Viva simulator (7-part rubric), OSCE, flashcards/spaced repetition, analytics | **Core Implemented** | End-to-end MCQ/viva flows verified, content reviewed |
| **v1.0 — Phase 5: Hardening & Pilot** | Security/load/PWA/accessibility audit, DPDP/CDSCO legal review, backup/restore drills, pilot (`15–30` residents, `5–10` specialists) | **Engineering Hardened (awaiting pre-pilot external approvals)** | Zero unresolved critical security/safety blockers |

---

## Remaining Engineering & Pre-Pilot Backlog

See [roadmap.md](roadmap.md) and [OPERATIONS_AND_PILOT.md](OPERATIONS_AND_PILOT.md) for the live checklist of remaining engineering QA, specialist content publication, infrastructure/auth setup, and external regulatory/licensing gates.
