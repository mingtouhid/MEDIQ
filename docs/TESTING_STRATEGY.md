# MEDIQ — Testing & Clinical Evaluation Strategy

**Quality Gates Baseline:** [MEDIQ_Blueprint.md](brief/MEDIQ_Blueprint.md) Part 17 · [CLAUDE.md](../CLAUDE.md)

---

## 1. Automated Engineering Test Pyramid

### 1.1 Unit Tests (`vitest`)
- **Location:** `apps/web/src/lib/**/__tests__/*.test.ts` (`pnpm test`).
- **Currently covered:**
  - Public env validation & secret-key guard (`env.test.ts`).
  - WHO ICD-11 key validation, URI parsing, markup stripping (`icd.test.ts`).
  - Navigation structure & active-route matching (`navigation.test.ts`).
- **Required additions per phase:**
  - *M1/M2:* API envelope/error helpers, search query sanitization, editorial workflow state-machine transitions.
  - *M3:* PII/de-identification detector, AI structured-output schema & citation-ID verifier, pathway deterministic safety triggers.
  - *M4:* **100% deterministic coverage** on every rating scale (`CIWA-Ar`, `COWS`, `YMRS`, `MADRS`, `HAM-D`, etc.), calculator (`QTc`, `BMI`, `CrCl`, anion gap, corrected calcium), and drug-interaction rule (normal, boundary, invalid, and unit-conversion cases).

### 1.2 Database & RLS Isolation Tests (`psql` against Postgres 17)
- **Location:** `supabase/tests/*.sql`, executed via `pnpm test:db` ([run-local.sh](../supabase/tests/run-local.sh)) in CI on every push/PR.
- **Coverage rules:**
  - Verify `mediq_enforce_rls` enables RLS on all `public` tables.
  - Simulate distinct `authenticated` users (`A`, `B`, `C` with `aal1` vs `aal2`) and `anon` via `request.jwt.claims`.
  - Test cross-user isolation (`notes`, `bookmarks`, `data_requests`, future `clinical_cases`, `ai_sessions`), cross-org isolation, self-privilege escalation prevention, MFA `aal2` enforcement, and `audit_events` immutability.
  - **Rule:** Every new `public` table MUST add isolation assertions in `supabase/tests/` in the same PR.

### 1.3 End-to-End & Accessibility Tests (Playwright + `@axe-core/playwright`)
- **Viewport & Theme Matrix (`CLAUDE.md` Rule 8):**
  - Widths: `390` px (mobile), `820` px (tablet), `1366` px (laptop), `1920` px (wide desktop).
  - Themes: `light` and `dark`.
  - Gate: Zero `serious` or `critical` axe accessibility violations; no horizontal overflow; functional keyboard navigation & `Ctrl/Cmd+K`.
- **Core E2E Journeys (Preview Mode + Local Supabase):**
  - Landing -> Auth -> Onboarding -> Dashboard -> Notes/Bookmarks -> Settings -> ICD-11 Search & Entity -> Admin MFA Gate -> Sign-out cache clear -> Offline fallback.

### 1.4 Build, Bundle & Security Gates (CI)
- `pnpm lint` (ESLint 9 + `eslint-config-next`)
- `pnpm typecheck` (`next typegen && tsc --noEmit`)
- `pnpm test` (`vitest`: 11 test files covering env, ICD, API response, nav, search, clinical AI, calculators/scales/pharma/SRS, sliding-window rate limiter, and M5 clinical/safety evaluation benchmark)
- `pnpm test:db` (152 SQL isolation checks across `001`–`008` verifying RLS on all `public` tables and zero `SECURITY DEFINER` in `public`)
- `pnpm test:backup` (full two-cluster Postgres 17 `pg_dump` -> clean `pg_restore` -> full `001`–`008` parity suite)
- `pnpm build` (`next build && serwist build serwist.config.mjs`)
- Client bundle grep ensuring zero `sb_secret_` or `service_role` tokens ship to `.next/static`.

---

## 2. Clinical & AI Evaluation Strategy (Phase 3–5 Gate)

### 2.1 Specialist-Reviewed Evaluation Dataset (§42)
Construct using synthetic or properly anonymised vignettes (never unapproved real patient records):
- `100` psychiatric clinical case scenarios
- `100` diagnostic classification (ICD-11) scenarios
- `100` differential diagnosis scenarios
- `50` emergency / red-flag scenarios (suicidality, NMS, serotonin syndrome, lithium toxicity, delirium, acute agitation, severe alcohol/opioid withdrawal)
- `50` psychopharmacology & monitoring scenarios
- `50` clinical documentation draft scenarios

### 2.2 Evaluation Metrics & Release Gates (§43)
- Deterministic calculators & scales: **100%** pass
- Critical RLS isolation tests: **100%** pass
- Critical emergency red-flag sensitivity (defined test set): **100%**
- ICD-11 classification test set accuracy: **>= 98%**
- Citation support & source attribution accuracy: **>= 95%**
- Critical user journeys (E2E): **>= 95%**
- Core UI loading: **< 2.5 s** at p75 under defined test conditions
- Security: **0** unresolved critical/high vulnerabilities

*Passing finite evaluation sets is a minimum release gate, not proof of real-world clinical safety. Post-pilot monitoring and specialist oversight remain mandatory.*
