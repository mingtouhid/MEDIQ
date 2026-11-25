# MEDIQ

Clinical intelligence, specialist learning and clinical productivity for doctors. Psychiatry first.
Web-first, installable **Progressive Web App** for phones, tablets, laptops and desktops.

> MEDIQ is clinician-support and learning software. It does not diagnose, prescribe, order
> investigations or sign documents. A qualified clinician reviews every output.

## Status: Milestone 1 (Foundation), in progress

| Area | State |
| --- | --- |
| Responsive app shell (phone bottom bar · tablet rail · laptop/desktop sidebar · wide-desktop context column) | Done, checked at 390, 820, 1366 and 1920 px, light and dark |
| PWA: manifest, icons, service worker, offline page, update prompt, cache cleared on sign-out | Done, private routes never cached |
| Supabase Auth: password + email link sign-in, sign-up, onboarding with consents | Connected to the live project (Mumbai); first real sign-up pending |
| Database: roles/permissions, profiles, organisations, consents, audit log, notes, bookmarks | Done, with RLS |
| RLS isolation suites (35 + 12 checks) | Passing locally and in CI; live project passes the Supabase security advisor |
| Notes (private workspace) | Built, needs a Supabase project |
| Admin area (server-gated, MFA-only permissions) | Audit viewer; authenticator-app set-up and code step built |
| Settings: profile editing, security (authenticator app), privacy & data (download my data, request deletion) | Built |
| ICD-11 search and diagnosis pages (WHO API, release 2026-01) | Preview on WHO's test server; switches to the official API when keys are added |
| Knowledge library, clinical case solver, tools, drugs, learning | Later milestones (see docs/roadmap.md) |

Without Supabase keys the app runs in **preview mode**: the whole interface works, sign-in and saving are off, and nothing is stored.

## Quick start

```bash
pnpm install
pnpm dev                 # http://localhost:3000 (preview mode until you add keys)
pnpm test                # unit tests
pnpm test:db             # migrations + RLS isolation suite on a throwaway Postgres 16/17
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
