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
