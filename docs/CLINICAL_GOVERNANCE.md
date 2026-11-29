# MEDIQ — Clinical Governance & Safety

**Product Classification (Current):** Clinician-support and postgraduate learning software  
**Safety Baseline:** [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Parts 7–11, 15 · [CLAUDE.md](../CLAUDE.md) Rules 5–7

---

## 1. Non-Negotiable Clinical Safety Boundaries

MEDIQ MUST NEVER:
1. Autonomously diagnose a patient or present an AI hypothesis as a confirmed diagnosis.
2. Prescribe medications, generate signed prescriptions, or issue treatment/investigation orders.
3. Autonomously sign or transmit clinical documentation (all generated documents remain `draft` until clinician review and explicit acceptance).
4. Replace emergency clinical assessment or specialist supervision.
5. Let generative AI compute rating-scale scores, clinical formulas, dose arithmetic, or primary drug-interaction severity (deterministic, unit-tested TypeScript code only).
6. Collapse `unknown`, `not_assessed`, or `contradictory` clinical states into `absent`.
7. Fabricate citations, DOIs, ICD-11 codes, diagnostic criteria, or drug doses.

---

## 2. Clinical Information Provenance & State Model

Every clinical finding and UI surface uses the visual taxonomy established in [finding-state.tsx](../apps/web/src/components/ui/finding-state.tsx) (icon + label + colour, never colour alone):
- **Fact states:** `present`, `absent` (explicitly assessed), `unknown`, `not_assessed` (dashed border), `contradictory`.
- **Attribution states:** `retrieved_source`, `ai_interpretation`, `clinician_confirmed`.
- **WHO ICD-11 rule:** Official WHO content is rendered unaltered under CC BY-ND 3.0 IGO with release (`2026-01`), source (`official` vs `test`), retrieval timestamp, and canonical URI ([source-note.tsx](../apps/web/src/components/icd/source-note.tsx)), clearly separated from MEDIQ teaching notes.

---

## 3. Content Governance & Editorial Workflow (M2+)

### 3.1 Separation of Duties
- Database permissions separate `content.edit` (author/revise drafts) from `content.approve` (review & approve for publication), both gated by `faculty_editor` in an MFA (`aal2`) session.
- Lifecycle states: `draft` -> `submitted` -> `approved` -> `published` -> `archived`.
- AI may assist drafting or summarisation, but unapproved AI output NEVER enters the curated Knowledge library or production RAG index.

### 3.2 Mandatory Content Metadata & Review Cadence
Every curated topic, clinical pathway, drug monograph, and question-bank item records:
- Author(s), independent clinical reviewer(s), version, publication/approval timestamp, next-review date, source references, licence/permission basis, and geographic/population applicability.
- **Review intervals:**
  - High-risk emergency pathways (e.g., suicide risk, NMS, serotonin syndrome, lithium toxicity, delirium, catatonia): every **6 months** or immediately upon guideline change.
  - Drug monographs & safety rules: every **6 months** or immediately upon major safety/regulatory alert.
  - Knowledge topics & question bank: **annually** or on classification/guideline update.
  - WHO ICD-11 releases: tracked explicitly per release identifier.

### 3.3 Copyright & Licensing Controls
- Rating scales (`MMSE`, `MoCA`, `PANSS`, etc.) and external textbooks/guidelines require documented licensing verification before reproduction in Phase 4.
- RAG ingestion stores source licence metadata and prohibits indiscriminate scraping of copyrighted full texts.

---

## 4. Clinical Governance Group & Regulatory Assessment (Pre-Pilot)

- **Governance roles:** Clinical Lead (Psychiatry), Psychiatry Content Editors, Pharmacology Reviewer, AI Safety Lead, Technical Lead, Privacy/Security Lead, and Legal/Regulatory Adviser.
- **Regulatory gate (§39):** Before commercial or external pilot launch, obtain qualified regulatory counsel regarding India's **Medical Devices Rules, 2017** / CDSCO SaMD guidance and **DPDP Act 2023 / Rules 2025** based on actual intended purpose and released workflows.
- **Safety incident reporting:** Production workflows (M3+) log validation/citation failures to `safety_events` and provide an in-app clinician feedback/error-reporting path linked to the governance review queue.
