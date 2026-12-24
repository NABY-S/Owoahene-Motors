\set ON_ERROR_STOP 1
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1,6) n;
insert into public.profiles (id, role_id, full_name, is_active)
  select ('00000000-0000-0000-0000-00000000000' || v.n)::uuid, r.id, v.code, v.n <> 6
  from (values (1,'super_admin'), (2,'manager'), (3,'inventory_manager'), (4,'sales_rep'),
    (5,'content_manager'), (6,'manager')) v(n, code) join public.roles r using (code);
insert into public.vehicles (reference, slug, model_id, year, publication_status, price)
  select v.ref, lower(v.ref), (select id from public.vehicle_models limit 1), 2020, v.pub, 100
  from (values ('PUB', 'published'), ('DRAFT', 'draft')) v(ref, pub);
insert into public.vehicle_private (vehicle_id, acquisition_cost) select id, 1000 from public.vehicles;
insert into public.customers (full_name, phone) values ('Mine', '0200000001'), ('Other', '0200000002');
insert into public.enquiries (customer_id, assigned_to)
  select id, case when full_name = 'Mine' then '00000000-0000-0000-0000-000000000004'::uuid end
  from public.customers;

create function public.expect_denied(statement text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'should have been denied: %', statement;
exception when insufficient_privilege then null;
end $$;
create function public.sign_in(n int) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false) $$;

set role anon;
do $$ begin
  assert (select count(*) from public.vehicles) = 1, 'visitor sees only published';
  perform public.expect_denied('select * from public.vehicle_private');
  perform public.expect_denied('select * from public.customers');
  perform public.expect_denied('update public.vehicles set price = 1');
end $$;

set role authenticated;
do $$ declare n int; begin
  perform public.sign_in(4);
  assert (select count(*) from public.customers) = 1, 'rep sees linked customer only';
  assert (select count(*) from public.enquiries) = 1, 'rep sees assigned enquiry only';
  assert (select count(*) from public.vehicle_private) = 0, 'rep must not see costs';
  assert (select count(*) from public.profiles) = 1, 'rep sees own profile only';
  update public.vehicles set price = 1; get diagnostics n = row_count;
  assert n = 0, 'rep cannot edit stock';
  perform public.expect_denied('update public.enquiries set assigned_to = null');
  perform public.expect_denied('update public.profiles set is_active = true');

  perform public.sign_in(3);
  assert (select count(*) from public.vehicle_private) = 2, 'inventory sees costs';
  assert (select count(*) from public.customers) = 0, 'inventory has no CRM';

  perform public.sign_in(5);
  assert (select count(*) from public.vehicle_private) = 0, 'content has no costs';
  perform public.set_vehicle_featured((select id from public.vehicles where reference = 'PUB'), true);

  perform public.sign_in(2);
  assert (select count(*) from public.customers) = 2, 'manager sees all customers';
  assert (select count(*) from public.audit_logs) = 0, 'manager has no audit log';

  perform public.sign_in(6);
  assert (select count(*) from public.customers) = 0, 'deactivated staff see nothing';
  assert (select count(*) from public.vehicles) = 1, 'deactivated staff are just visitors';

  perform public.sign_in(1);
  assert (select count(*) from public.audit_logs) > 0, 'admin reads audit log';
  perform public.expect_denied('delete from public.audit_logs');
  perform public.expect_denied('delete from public.vehicles');
end $$;
reset role;

do $$ declare v uuid; c uuid; begin
  select id into v from public.vehicles limit 1;
  select id into c from public.customers limit 1;
  insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price) values (c, v, now() + interval '1 day', 5);
  begin
    insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price) values (c, v, now() + interval '1 day', 5);
    raise exception 'double reservation allowed';
  exception when unique_violation or raise_exception then null;
  end;
  assert not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity), 'RLS missing';
end $$;
