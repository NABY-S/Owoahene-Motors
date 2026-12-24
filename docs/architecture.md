# Architecture

Pages (Server Components) → feature queries/actions → Supabase (PostgreSQL, Auth, Storage).
Client components only where interaction needs them.

## Routes

| Route                                                                                                           | Purpose       | Now                          |
| --------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------- |
| `/`, `/contact`                                                                                                 | Home, contact | starter pages                |
| `/vehicles`, `/vehicles/[slug]`, `/compare`, `/favourites`                                                      | Showroom      | only `/vehicles` placeholder |
| `/admin/login`                                                                                                  | Staff sign-in | email and password           |
| `/admin/...` (vehicles, enquiries, appointments, reservations, sales, staff, reports, content, settings, audit) | Dashboard     | protected shell only         |

## Authentication

- Supabase Auth, email and password, invitation only. **Turn public sign-up off** in Supabase.
- Role lives in `profiles.role_id`; only trusted server code can write profiles.
- Three layers: `proxy.ts` (early redirect), `requireStaff()` (every protected page and action),
  Row Level Security (the database itself). Layouts alone do not protect Server Actions.
- Deactivation: `profiles.is_active` is checked by RLS and `requireStaff()` on each request.
- Sign-in attempts rely on Supabase Auth's rate limits.

## Supabase plan

- Separate development and production projects.
- Browser and server use the anon key under RLS. The service-role key is server only,
  for staff invitations and similar.
- Storage: `vehicle-media` (published photos), `private-media` (drafts, documents).
- Internal cost and notes go in a separate staff-only table, because RLS filters rows, not columns.
- Reservation and sale changes run as database functions in one transaction.

## To settle

- Rate limiting and email provider.
- Ghana Data Protection Act, 2012 (Act 843): consent wording, retention, registration with the
  Data Protection Commission. Needs checking before launch.

## Booking rules (to confirm with the dealership)

Monday to Saturday, visits start 8:00–16:00 on the hour or half hour, one hour long, up to 60 days
ahead. A car or staff member cannot have two confirmed visits at once. The rules are in the `crm`
migration. Website forms are limited to 5 per network address per 10 minutes and 8 per phone per day.
The forms need `SUPABASE_SERVICE_ROLE_KEY` on the server.

## Reservation and sale rules (to confirm with the dealership)

A reservation holds an available car (default 7 days). Holds without a received deposit expire on
their own; holds with a deposit are only flagged overdue. Sales cannot be edited or deleted: notes can
be added, payments voided with a reason, and a sale refunded. Expiry runs when pages are visited, and
every 15 minutes if the `pg_cron` extension is enabled before the `sales` migration is applied.
