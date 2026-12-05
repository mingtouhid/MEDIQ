# Setup: Supabase (free), GitHub and deployment

## Current state (2026-11-30)
- Supabase project **MEDIQ** (ref `ijsraylifekvnfygtntn`), region `ap-south-1` (Mumbai), Postgres 17.12.
- Migrations applied: `20261125081122_foundation`, `20261125081204_security_advisor_fixes`, `20261125091124_data_requests`, `20261128150000_preferences_and_admin_ops`, `20261128160000_knowledge_library`, `20261129194500_icd_intelligence`, `20261129220000_clinical_intelligence`, `20261130100000_toolkit_pharma_learning`, `20261130120000_eval_and_hardening`.
- Auth URL configuration (`Site URL` = `https://mediq-xh3v.vercel.app`, callbacks for Vercel + `http://localhost:3000/auth/callback`) and minimum password length (`10`) synced to remote.
- Still optional/manual in dashboard: custom production SMTP (Resend/Brevo) and Leaked Password Protection (Pro/Auth Console).

## 1. Create the Supabase project (Free plan)
1. supabase.com → New project. Region: **South Asia (Mumbai) `ap-south-1`**. Save the database password in a password manager.
2. **Project Settings → API Keys**: copy the **Project URL** and the **publishable key** (`sb_publishable_…`).
   Do **not** copy the secret / service_role key anywhere in this app.
3. **Authentication → URL Configuration**
   - Site URL: your deployed URL (or `http://localhost:3000` for now)
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback`
4. **Authentication → Providers → Email**: keep "Confirm email" ON. Set minimum password length to 10.
5. **Multi-Factor**: TOTP (authenticator app) is free and on by default. Admin permissions only work in MFA sessions.

## 2. Apply the database migrations
Option A, Supabase CLI (recommended):
```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push          # applies supabase/migrations/*
```
Option B: paste each file from `supabase/migrations/` (in order) into **SQL Editor** and run it.

Then make yourself the first platform admin (SQL Editor, once, after you have signed up):
```sql
insert into public.user_roles (user_id, role_key)
select id, 'platform_admin' from auth.users where email = 'you@example.com';
```

## 3. Run locally against Supabase
```bash
cp apps/web/.env.example apps/web/.env.local   # fill in URL + publishable key
pnpm dev
```

## 4. GitHub
- CI runs on every push and pull request (`.github/workflows/ci.yml`): lint, types, unit tests, build,
  bundle secret scan, and the RLS isolation suite on Postgres 17.
- **Nightly backup** (`.github/workflows/db-backup.yml`): add a repository secret `SUPABASE_DB_URL`
  (Supabase → Connect → *Session pooler* connection string). Backups are kept 7 days as private artifacts.

## 5. Free-plan limits to know
| Limit | Effect | What we do |
| --- | --- | --- |
| No automatic backups | Data loss risk | Nightly `pg_dump` workflow above |
| Paused after 1 week of low activity | App stops working until restored | The nightly backup generates activity; restore from the dashboard if paused |
| 500 MB database per project | Enough for development | Monitor in Settings → Usage |
| 2 active free projects | One for dev, one for staging | — |

Use only **test or synthetic data** on the free plan. Move to a paid plan (backups, no pausing) before real users.

## 6. Deploying the web app
Any Node host that runs `pnpm build && pnpm start` works. Free options for development:
- **Vercel Hobby**: simplest for Next.js. Its terms limit Hobby to personal, non-commercial use, so use it only
  for private development and testing, and move to a paid plan before MEDIQ is offered to users.
  Set Root Directory = `apps/web`, add the three `NEXT_PUBLIC_*` variables, build command `pnpm build`.
- Any other Node 22 host (Render, Railway, a VPS in India) with the same commands.

The PWA (service worker, install prompt) works only on HTTPS production builds.
