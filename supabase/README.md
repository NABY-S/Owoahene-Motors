# Migrations

- Name: `YYYYMMDDHHMMSS_short_description.sql`. Never edit an applied migration; add a new one.
- Every table: UUID primary key, `created_at`, `updated_at` + `private.set_updated_at` trigger,
  foreign keys with indexes, and Row Level Security enabled in the same migration.
- Apply to a local or development project only. Production needs explicit approval.
- `tests/` holds SQL checks for constraints and RLS policies.
