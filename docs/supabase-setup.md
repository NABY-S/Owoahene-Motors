# Connect a development Supabase project

1. At supabase.com create a new project for testing only (not the live one).
2. Authentication → sign-up settings: turn **off** new user sign-ups.
3. Copy `.env.example` to `.env.local` and fill in the project URL, publishable key and secret key.
   Keep the secret key private; never send it in chat or commit it.
4. Paste `supabase/setup.sql` into the SQL Editor and run it (or apply `supabase/migrations/` in
   name order). Do not run anything in `supabase/local/` or `supabase/tests/` there.
5. `npm run setup:admin`, `npm run setup:samples`, `npm run setup:check`, then `npm run dev`.

The admin script checks for existing profiles and Auth users by email and stops without changing
them if it finds a match. Run it in an interactive terminal to enter the password without echoing it.

A step-by-step version for first-time users is in `START HERE.md`.

## Staff invitations and email

- Set `NEXT_PUBLIC_SITE_URL` to the site's real address first: invitation links are built from it.
- Staff are invited under **Staff management**. Copy the one-time link and send it to that person only.
- Optional email notifications need `RESEND_API_KEY` and `EMAIL_FROM` (a verified sender at resend.com).
  For retries, have a scheduler call `/api/cron/notifications` with `Authorization: Bearer $CRON_SECRET`.
