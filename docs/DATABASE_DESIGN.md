# MEDIQ — Database Design & Schema Roadmap

**Engine:** PostgreSQL 17 (Supabase `ap-south-1`)  
**Migrations Directory:** [supabase/migrations/](../supabase/migrations/)  
**RLS Policy Matrix:** [rls-matrix.md](rls-matrix.md)

---

## 1. Core Database Conventions

1. **Schema Split ([ADR-011](architecture-decisions.md)):**
   - `public` holds all PostgREST-reachable tables. Every table in `public` MUST have Row Level Security enabled; event trigger `mediq_enforce_rls` enforces this automatically on `CREATE TABLE`.
   - `private` is non-exposed and holds `SECURITY DEFINER` helpers (`set search_path = ''`, explicit `auth.uid()` / permission checks) and internal triggers.
2. **Least Privilege:** `anon` has zero table/function privileges. `authenticated` receives minimal explicit column/table grants narrowed by RLS policies wrapping `(select auth.uid())` and `(select private.has_permission(...))` for query-plan caching.
3. **MFA Enforcement ([ADR-013](architecture-decisions.md)):** Privileged roles (`faculty_editor`, `organization_admin`, `platform_admin`) evaluate to `true` in `private.has_permission()` only when `auth.jwt() ->> 'aal' = 'aal2'`.
4. **Timestamps & Identifiers:** All timestamps are `timestamptz` (stored UTC, formatted IST in UI). UUID PKs (`gen_random_uuid()` or UUIDv7 when introduced) are used for distributed/domain entities; `bigint generated always as identity` is used for high-volume append-only logs (`audit_events`).
5. **Staged Migrations:** Never edit an applied migration; add forward migrations in `supabase/migrations/` and matching RLS isolation tests in `supabase/tests/`.

---

## 2. Implemented Schema (M1 Foundation — Existing Migrations)

Covered by:
- [20261125081122_foundation.sql](../supabase/migrations/20261125081122_foundation.sql)
- [20261125081204_security_advisor_fixes.sql](../supabase/migrations/20261125081204_security_advisor_fixes.sql)
- [20261125091124_data_requests.sql](../supabase/migrations/20261125091124_data_requests.sql)

```mermaid
erDiagram
  "auth.users" ||--|| profiles : "1:1 via trigger"
  profiles ||--o{ user_roles : has
  roles ||--o{ user_roles : defines
  roles ||--o{ role_permissions : maps
  permissions ||--o{ role_permissions : grants
  organizations ||--o{ organization_members : contains
  profiles ||--o{ organization_members : joins
  profiles ||--o{ consents : records
  profiles ||--o{ audit_events : triggers
  profiles ||--o{ notes : owns
  profiles ||--o{ bookmarks : owns
  profiles ||--o{ data_requests : submits

  profiles {
    uuid id PK
    text display_name
    text specialty
    smallint training_year
    text institution
    text preferred_language
    text[] interests
    boolean verified_clinician
    timestamptz onboarded_at
  }
  notes {
    uuid id PK
    uuid owner_id FK
    text title
    text body
    timestamptz updated_at
  }
  bookmarks {
    uuid id PK
    uuid owner_id FK
    text kind
    text ref
    text label
  }
  data_requests {
    uuid id PK
    uuid user_id FK
    text kind
    text status
    text reason
    uuid resolved_by FK
  }
```

### Existing RPC Surface
- `public.has_permission(perm text)` -> `private.has_permission(perm)`
- `public.complete_onboarding(...)` -> `private.complete_onboarding(...)` (enforces `roles.self_service` and required consents)
- `public.admin_set_role(p_user uuid, p_role text, p_grant boolean)` -> `private.admin_set_role(...)` (requires `roles.manage` + `aal2`)
- `public.create_data_request(p_kind text, p_reason text)` -> `private.create_data_request(...)` (idempotent open erasure request)

---

## 3. Planned Schema Additions by Milestone

### 3.1 M1 Close-out Migration (Preferences & Admin Request Processing)
- `public.user_preferences` (`user_id` PK/FK -> `profiles`, `default_knowledge_mode`, `clinical_density`, `show_academic_notes`, `updated_at`) — owner-only CRUD.
- `private.admin_resolve_data_request(...)` + `public.admin_resolve_data_request(...)` — requires `roles.manage` + `aal2`, audited in `audit_events`.

### 3.2 M2 Migrations — ICD Intelligence & Knowledge Library

#### Domain B: Knowledge & Editorial
- `public.specialties` (`id`, `slug`, `name`, `is_active`, `sort_order`)
- `public.content_categories` (`id`, `specialty_id`, `parent_id`, `slug`, `name`, `sort_order`) — holds the 24 Psychiatry taxonomy areas.
- `public.topics` (`id`, `specialty_id`, `category_id`, `slug`, `title`, `summary`, `status` [`draft`/`submitted`/`approved`/`published`/`archived`], `current_version`, `owner_id`, `approved_by`, `approved_at`, `next_review_at`, `search_vector` `tsvector` GIN-indexed)
- `public.topic_sections` (`id`, `topic_id`, `mode` [`clinical`/`academic`], `section_key`, `title`, `body_markdown`, `sort_order`)
- `public.clinical_references` (`id`, `title`, `publisher`, `source_type`, `publication_year`, `doi_or_identifier`, `canonical_url`, `licence`, `evidence_level`)
- `public.topic_references` (`topic_id`, `reference_id`, `citation_note`, `section_key`)
- `public.content_versions` & `public.content_reviews` (immutable audit trail; reviewer cannot be the same author for final `approved` transition unless policy explicitly permits)

#### Domain C: ICD Persistence
- `public.icd_releases` (`release_id` PK, `title`, `is_active`, `released_at`)
- `public.icd_entities` (`uri` PK, `release_id`, `code`, `title`, `class_kind`, `cached_payload` jsonb, `fetched_at`) — permitted public metadata cache only
- `public.icd_coding_sessions` (`id`, `owner_id`, `case_id` nullable, `release_id`, `query_text`, `created_at`) — owner-only RLS
- `public.icd_coding_results` (`id`, `session_id`, `entity_uri`, `code`, `title`, `postcoordination` jsonb, `clinician_verified` boolean)

### 3.3 M3 Migrations — Clinical Cases, Pathways & AI Governance

#### Domain D: Clinical Cases & Pathways
- `public.clinical_cases` (`id`, `owner_id`, `specialty_id`, `title`, `anonymised_age_band`, `sex`, `narrative`, `status`, `created_at`, `updated_at`) — strict `owner_id = (select auth.uid())`, admins excluded.
- `public.case_sections` (`id`, `case_id`, `section_key`, `content` jsonb, `updated_at`)
- `public.case_findings` (`id`, `case_id`, `section_key`, `label`, `state` check in `('present','absent','unknown','not_assessed','contradictory')`, `provenance` check in `('clinician_entered','narrative_extracted','imported','ai_inferred')`, `confirmed_by_clinician` boolean, `evidence_excerpt`)
- `public.case_differentials`, `public.case_investigations`, `public.case_management_plans`
- `public.clinical_documents` (`id`, `case_id`, `doc_type`, `status` check in `('draft','clinician_accepted','archived')`, `content_markdown`, `version`, `accepted_at`) — never auto-signed.
- `public.clinical_pathways`, `public.pathway_versions`, `public.pathway_nodes`

#### Domain G: AI, RAG & Governance
- `extensions.vector` (`pgvector`) + `public.knowledge_chunks` (`id`, `topic_id`, `reference_id`, `chunk_text`, `section_meta` jsonb, `embedding` `vector(1536)` with HNSW index, `tsv` `tsvector`)
- `public.model_registry` (`id`, `provider`, `model_id`, `capabilities` jsonb, `context_limit`, `evaluated_workflows` text[], `clinical_eval_status`, `fallback_model_id`, `is_enabled`)
- `public.prompt_versions`, `public.ai_sessions`, `public.ai_messages`, `public.ai_runs`, `public.ai_citations`, `public.ai_feedback`, `public.safety_events`, `public.usage_records`
- Provider API keys stay in hosting/server environment secrets, never in browser-readable rows.

### 3.4 M4 Migrations — Pharmacology, Tools & Learning
- **Domain E (Pharmacology):** `drugs`, `drug_products`, `drug_doses`, `drug_interactions`, `drug_contraindications`, `drug_monitoring`, `drug_references`.
- **Tools:** `clinical_tools`, `scale_versions`, `scale_items`, `scale_sessions`, `scale_responses`.
- **Domain F (Learning):** `question_banks`, `questions`, `question_options`, `question_explanations`, `user_attempts`, `revision_items`, `viva_sessions`, `viva_turns`, `learning_goals`, `learning_progress`.

---

## 4. Indexing & Retention Rules
- Every FK column and RLS policy predicate (`owner_id`, `user_id`, `organization_id`, `case_id`) has a B-tree index.
- Every new table requires negative & cross-tenant isolation tests in `supabase/tests/` before release.
- Soft deletion is omitted on private clinical notes/cases; user erasure requests cascade deletion from `auth.users` -> `profiles` -> owned data while retaining anonymized/minimal legal audit metadata (`actor_id` set `NULL` via `on delete set null` on `audit_events`).
