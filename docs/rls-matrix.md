# RLS policy matrix (M1 tables)

`anon` has no access to any table. "Admin" = `platform_admin` in an MFA (aal2) session.

| Table | Owner / self | Same-org member | Admin | Writes |
| --- | --- | --- | --- | --- |
| profiles | read, update own (name, institution, language, interests, training year) | read | read | `verified_clinician`, `onboarded_at`, roles: never by the user directly |
| user_roles | read own | — | read all | only via `complete_onboarding` (self-service roles) or `admin_set_role` (audited) |
| organizations | read own orgs | read | read | none via API yet |
| organization_members | read own rows | read members of own orgs | — | none via API yet |
| consents | read own | — | — | append via `complete_onboarding` |
| audit_events | read own | — | read all | append-only via `private.log_audit`; no update/delete for anyone |
| notes | full CRUD on own | — | **no access** | owner only |
| bookmarks | read/insert/delete own | — | **no access** | owner only |
| data_requests | read own | — | read all (to process) | via `create_data_request` only (export / erasure; one open erasure) |
| roles, permissions, role_permissions | read | read | read | migrations only |

Tested by `supabase/tests/001_rls_isolation.sql` (35 checks) and `002_data_requests.sql` (12 checks).
