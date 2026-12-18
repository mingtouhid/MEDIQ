# MEDIQ

Clinical intelligence, specialist learning and clinical productivity for doctors. Psychiatry first.
Web-first, installable **Progressive Web App** for phones, tablets, laptops and desktops.

> MEDIQ is clinician-support and learning software. It does not diagnose, prescribe, order
> investigations or sign documents. A qualified clinician reviews every output.

## Status: Milestones M1–M5 core implemented; pre-pilot gates in progress

| Area | State |
| --- | --- |
| Responsive app shell (phone bottom bar · tablet rail · laptop/desktop sidebar · wide-desktop context column) | Done, verified at 390, 820, 1366 and 1920 px, light and dark |
| PWA: manifest, icons, service worker, offline page, update prompt, cache cleared on sign-out | Done, private routes never cached (`NetworkOnly`) |
| Supabase Auth: password + email link sign-in, sign-up, onboarding with consents | Connected to live project (`ap-south-1`, Mumbai); production SMTP & first live user pending |
| Database: roles/permissions, profiles, preferences, clinical, ICD, knowledge, pharma, learning, eval | Done, with RLS across all `public` tables |
| Automated checks (`lint`, `typecheck`, `test`, `test:e2e`, `test:db`, `test:backup`) | Vitest unit/safety suite, Playwright + axe-core E2E, 152 PG17 RLS checks, and dump/restore parity |
| Workspace, Admin & Settings (notes, bookmarks, preferences, MFA `aal2` admin/editorial, DPDP export/erasure) | Built |
| ICD-11 search, ECT, postcoordination & coding sessions (WHO API, release 2026-01) | Live on WHO's official API (`id.who.int`) |
| Knowledge library, Clinical Case Solver, 12 Pathways, Toolkit, Pharmacology & Learning Engine | Core built; specialist topic/pathway publication & 450-scenario eval gate pending (see [docs/roadmap.md](docs/roadmap.md)) |

Without Supabase keys (or with `NEXT_PUBLIC_MEDIQ_PREVIEW=1`) the app runs in **preview mode**: the whole interface works, sign-in and saving are off, and nothing is stored.

## Quick start

```bash
pnpm install
pnpm dev                 # http://localhost:3000 (preview mode until you add keys)
pnpm test                # unit & safety evaluation tests
pnpm test:e2e            # Playwright E2E, axe-core accessibility & p75 checks
pnpm test:db             # migrations + RLS isolation suite on a throwaway Postgres 17
pnpm test:backup         # Postgres 17 dump & clean restore parity drill
pnpm build && pnpm start # production build incl. service worker (PWA works only in production)
```

Connecting Supabase (free plan), GitHub secrets and deployment: see **[docs/setup.md](docs/setup.md)**.

## Repository layout

```
apps/web/                 Next.js 16 app (App Router, React 19, Tailwind CSS 4, Serwist)
  src/app/                routes: /, /auth/*, /onboarding, /app/*, /admin, /offline, /privacy
  src/components/shell/   responsive navigation, command bar (Ctrl/Cmd-K), account menu
  src/components/pwa/     service-worker registration, update prompt, network status
  src/components/ui/      design-system primitives incl. clinical finding-state chips
  src/lib/                env schema, Supabase clients, data-access layer (auth.ts)
  src/app/sw.ts           service worker: NetworkOnly for every private route
supabase/
  migrations/             SQL migrations (source of truth for the schema and RLS)
  tests/                  RLS isolation suite + runner (plain Postgres, no Docker needed)
docs/                     setup, architecture decisions (ADRs), RLS matrix, security
.github/workflows/        CI and nightly database backup
```

## Non-negotiable rules for contributors

See [CLAUDE.md](CLAUDE.md). In short: RLS on every table, no secrets in the browser,
deterministic code for every score and calculation, no fabricated clinical content or citations,
and generated clinical documents stay drafts until a clinician accepts them.
