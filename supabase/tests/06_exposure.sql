-- What can a visitor who is not signed in reach? Fail if this ever widens by accident.
do $$
declare found text;
begin
  select string_agg(p.proname, ',' order by p.proname) into found
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
    and p.proname not in ('expect_denied', 'expect_rule', 'sign_in', 'slot');
  assert found = 'expire_reservations,record_view', 'visitor functions: ' || found;

  select string_agg(distinct table_name, ',') into found from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and privilege_type <> 'SELECT';
  assert found is null, 'visitors can write: ' || found;

  select string_agg(table_name, ',' order by table_name) into found from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon' and table_name in ('customers', 'enquiries',
    'appointments', 'reservations', 'sales', 'sale_payments', 'profiles', 'audit_logs', 'vehicle_private',
    'notifications', 'form_submissions');
  assert found is null, 'visitors can read: ' || found;

  select string_agg(tablename, ',') into found from pg_tables where schemaname = 'public' and not rowsecurity;
  assert found is null, 'no row security: ' || found;
end $$;
