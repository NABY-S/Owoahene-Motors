grant execute on function public.expect_denied(text), public.sign_in(int) to service_role;
create function public.expect_rule(statement text, wanted text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'rule not enforced: %', statement;
exception when raise_exception then
  if sqlerrm not like wanted then raise; end if;
end $$;
-- next Monday 10:00 Accra
create function public.slot(hour text) returns timestamptz language sql as
  $$ select ((date_trunc('week', now() at time zone 'Africa/Accra') + interval '7 days')::date + hour::time)
     at time zone 'Africa/Accra' $$;
-- free the car the access test reserved
update public.reservations set status = 'cancelled' where status = 'pending';
update public.vehicles set status = 'available' where reference = 'PUB';
select set_config('request.jwt.claim.sub', '', false);

set role anon;
select public.expect_denied($q$select public.submit_request('general','a','0200000009',null,'m',null,null,'ip')$q$);
reset role;
set role service_role;
do $$
declare v uuid := (select id from public.vehicles where reference = 'PUB');
begin
  perform public.submit_request('test_drive', 'Ama', '0200000009', null, 'hi', v, public.slot('10:00'), 'a');
  perform public.submit_request('general', 'Someone else', '0200000009', 'x@y.co', 'again', null, null, 'a');
  assert (select count(*) from public.customers where phone = '0200000009' and full_name = 'Ama') = 1, 'no overwrite';
  perform public.expect_rule(format('select public.submit_request(%L,%L,%L,null,null,%L,%L,%L)',
    'viewing', 'B', '0200000010', v, public.slot('22:00'), 'b'), 'Visits are%');
  for i in 1..3 loop
    perform public.submit_request('general', 'Ama', '0200000009', null, 'm', null, null, 'a');
  end loop;
  perform public.expect_rule($q$select public.submit_request('general','A','0200000011',null,'m',null,null,'a')$q$, 'Too many%');
end $$;
reset role;

set role authenticated;
do $$
declare a uuid; e uuid; v uuid := (select id from public.vehicles where reference = 'PUB');
  c uuid; rep uuid := '00000000-0000-0000-0000-000000000004';
begin
  perform public.sign_in(2);
  assert (select count(*) from public.list_assignees()) = 3, 'admin, manager and rep';
  select id into a from public.appointments limit 1;
  update public.appointments set status = 'confirmed', assigned_to = rep where id = a;
  select customer_id into c from public.appointments where id = a;
  perform public.expect_rule(format('insert into public.appointments (customer_id, vehicle_id, kind, starts_at) values (%L,%L,%L,%L)',
    c, v, 'viewing', public.slot('10:30')), 'That time is already booked%');
  perform public.expect_rule(format('update public.appointments set status = %L where id = %L', 'completed', a), 'Attendance%');
  select id into e from public.enquiries where enquiry_type = 'test_drive';
  update public.enquiries set assigned_to = rep, status = 'contacted' where id = e;
  assert (select count(*) from public.enquiry_activities where enquiry_id = e) = 2, 'history';
  perform public.expect_rule(format('update public.enquiries set assigned_to = %L where id = %L',
    '00000000-0000-0000-0000-000000000003', e), 'That person%');

  perform public.sign_in(4);
  assert (select count(*) from public.list_assignees()) = 1, 'rep sees self only';
  perform public.expect_denied(format('update public.enquiries set customer_id = (select id from public.customers where full_name = %L) where id = %L', 'Mine', e));
  update public.enquiries set status = 'interested' where id = e;
end $$;
reset role;
