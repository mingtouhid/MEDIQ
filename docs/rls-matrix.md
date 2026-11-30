# RLS policy matrix (M1 tables)

`anon` has no access to any table. "Admin" = `platform_admin` in an MFA (aal2) session.

| Table | Owner / self | Same-org member | Admin | Writes |
| --- | --- | --- | --- | --- |
| profiles | read, update own (name, institution, language, interests, training year) | read | read | `verified_clinician`, `onboarded_at`, roles: never by the user directly |
| user_preferences | read, insert, update own | — | **no access** | owner only |
| user_roles | read own | — | read all | only via `complete_onboarding` (self-service roles) or `admin_set_role` (audited) |
| organizations | read own orgs | read | read | none via API yet |
| organization_members | read own rows | read members of own orgs | — | none via API yet |
| consents | read own | — | — | append via `complete_onboarding` |
| audit_events | read own | — | read all | append-only via `private.log_audit`; no update/delete for anyone |
| notes | full CRUD on own | — | **no access** | owner only |
| bookmarks | read/insert/delete own | — | **no access** | owner only |
| data_requests | read own | — | read all (to process) | create via `create_data_request`; resolve via `admin_resolve_data_request` (`aal2`) |
| specialties, content_categories, clinical_references | read | read | read / editor (`aal2`) | categories/specialties via migrations; references via `content.edit` (`aal2`) |
| topics, topic_sections, topic_references | read `published` only | — | read/edit drafts (`faculty_editor` `aal2`) | `editor_create_topic`, `editor_submit_topic`, `editor_review_topic`, `editor_set_topic_icd`, `editor_reopen_topic` (`aal2`) |
| content_reviews | — | — | `faculty_editor` (`aal2`) | append-only via editorial RPCs |
| icd_releases | read | read | read | migrations only |
| icd_coding_sessions, icd_coding_results | full CRUD on own (validates case ownership) | — | **no access** | owner only (`icd_coding_results` validates `session_id`) |
| clinical_cases, case_findings, case_differentials, case_investigations, case_management_plans, clinical_documents | full CRUD on own | — | **no access** | owner only (child writes verify `case_id` ownership; documents enforce `draft` start + `clinician_accepted` review) |
| clinical_pathways, knowledge_chunks | read `published` only | — | read/edit (`faculty_editor` `aal2`) | pathways via editorial RPCs (`aal2`); RAG `knowledge_chunks` sync strictly on publish |
| pathway_reviews | — | — | `faculty_editor` (`aal2`) | append-only via pathway RPCs |
| model_registry, prompt_versions | read enabled/active | read enabled/active | `platform_admin` (`aal2`, `ai.manage`) | `platform_admin` (`aal2`) via RLS or `admin_set_default_clinical_model` |
| ai_sessions, ai_messages, ai_citations, ai_feedback | owner CRUD/insert | — | **no access** | owner only |
| ai_runs, usage_records, safety_events | owner read/insert (redacted telemetry only) | — | `platform_admin` (`aal2`, `ai.manage`) | gateway server writes; admins resolve safety queue |
| roles, permissions, role_permissions | read | read | read | migrations only |
| drugs, drug_doses, drug_interactions, drug_contraindications, drug_monitoring, drug_references | read `published` only | — | `faculty_editor` (`aal2`) via `editor_review_drug` | migrations + MFA editorial review (`aal2`) |
| clinical_tools, question_banks, questions, question_explanations | read active/published only (explanations after attempt) | — | `faculty_editor` (`aal2`) | migrations + `submit_mcq_attempt` server grading |
| scale_sessions, user_attempts, learning_topics, revision_items, viva_sessions, viva_turns, learning_goals | full CRUD on own | — | **no access** | owner only (`scale_sessions` validates `case_id` ownership; `viva_turns` validates `session_id`) |
| eval_runs | **no access** | — | `platform_admin` (`ai.manage`, `aal2`) / `faculty_editor` (`content.approve`, `aal2`) | append-only insert (`aal2`) with auto-audit trigger; no update/delete |

Tested by `supabase/tests/001_rls_isolation.sql` (35 checks), `002_data_requests.sql` (12 checks), `003_preferences_and_admin_ops.sql` (13 checks), `004_knowledge_library.sql` (17 checks), `005_icd_intelligence.sql` (11 checks), `006_clinical_intelligence.sql` (26 checks), `007_toolkit_pharma_learning.sql` (25 checks), and `008_eval_and_hardening.sql` (13 checks) = **152 checks** verified cleanly including restored-DB parity (`verify-backup-restore.sh`).
