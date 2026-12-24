# Owoahene Motors

Dealership website and management platform. Version 1.0 for testing. **New here? Open `START HERE.md`.** Before going live: `docs/launch-checklist.md`.

## Run locally

    npm install
    npm run setup:env
    npm run dev            # http://localhost:3000
    npm run check          # format, lint, types, tests, build

Needs Node 22+. Without Supabase keys the public pages work and `/admin` redirects to sign-in.
bash supabase/tests/run.sh # database tests (local PostgreSQL)
npm run db:bundle # rebuild supabase/setup.sql after changing migrations

## Static migration (in progress; do not deploy)

`npm run build:static` builds the static application into ignored `dist-static/`. It reads
only the confirmed project's URL and publishable key from environment variables, or from `.env.local`
if neither variable is set; the service-role key is
never copied into the static build. Static staff sign-in validates the current Auth user, active
profile and role permissions. The reports screen calls the permission-checked `run_report` RPC
and exports returned Supabase data as CSV. Inventory lists staff-visible Supabase vehicles and
supports creating/editing public details separately from private vehicle fields, publication and
archive actions, catalogue values, and vehicle-photo upload/order/primary/removal operations. These
operations use the authenticated browser session, existing RPCs and RLS/storage policies; the
service-role key is not included in the static build. Private values are queried only from
`vehicle_private` in the permission-gated staff editor. Other management pages remain unavailable.

The local `supabase/functions/staff-admin/` source contains invitation and recovery-link handling
that keeps the service-role key server-side. It is not deployed or connected to the static UI.
Inventory writes were not exercised against production during this local implementation. Supabase
must continue to enforce `inventory.manage` through its deployed grants, RLS policies, RPC
permissions and storage policies; the client does not bypass those checks. No production project or
data was changed. The static staff session uses browser session storage rather than server-side
HttpOnly cookies; review XSS and deployment security before using real accounts.
Do not publish this incomplete build or use GitHub Pages commercially until its terms are resolved.

The Pages workflow builds only `dist-static/` and uses relative paths under `/Owoahene-Motors/`.
Before any approved deployment, set the Pages source to **GitHub Actions** and configure repository
variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` with the confirmed
project URL and its public publishable key. Never put a secret or service-role key in these
variables. A push to `main` or a manual workflow run can deploy the artifact once configured.
The existing managed Pages deployment remains unchanged until those GitHub settings are changed.

`npm run lint` checks the application with ESLint and the Edge Function with Deno lint.
`npm run typecheck:edge` checks the Edge Function with Deno separately from the Next.js type-check.
Deno lint permits the function's existing pinned HTTPS import; other Deno lint rules still apply.

## Layout

    src/app/(public)          public website
    src/app/admin             staff area ((protected) requires a staff role)
    src/components/{ui,layout} reusable components (kebab-case files, named exports)
    src/features              business modules, added phase by phase
    src/lib                   env, auth, Supabase, helpers
    supabase/                 migrations and SQL tests
    data/sample               placeholder vehicles (not real stock or prices)
    scripts/                  setup helpers (npm run setup:*)
    docs/                     architecture, database design, launch checklist
