insert into public.vehicles (reference, slug, model_id, year, price)
  select x, lower(x), (select id from public.vehicle_models limit 1), 2020, 100 from unnest(array['S1','S2']) x;
set role authenticated;
select public.sign_in(2);
do $$
declare v uuid := (select id from public.vehicles where reference = 'S1');
  w uuid := (select id from public.vehicles where reference = 'S2');
  a uuid; b uuid; r uuid; s uuid;
  me uuid := '00000000-0000-0000-0000-000000000002';
  res text := 'insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price) values (%L,%L,%L,100)';
begin
  perform public.sign_in(2);
  select id into a from public.customers where full_name = 'Mine';
  select id into b from public.customers where full_name = 'Other';
  insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price)
    values (a, v, now() + interval '1 day', 100) returning id into r;
  assert (select status from public.vehicles where id = v) = 'reserved', 'reserving holds the car';
  perform public.expect_rule(format(res, b, v, now() + interval '1 day'), '%not available%');
  perform public.expect_rule(format('update public.vehicles set status = %L where id = %L', 'available', v), '%has a reservation%');
  perform public.expect_rule(format('update public.vehicles set status = %L where id = %L', 'sold', w), 'Record a sale%');
  perform public.expect_rule(format('update public.reservations set status = %L where id = %L', 'converted', r), 'Record the sale%');
  update public.reservations set deposit_amount = 30, deposit_status = 'received' where id = r;
  assert (select status from public.reservations where id = r) = 'deposit_received', 'deposit status';
  perform public.expect_rule(format('insert into public.sales (customer_id, vehicle_id, salesperson_id, selling_price) values (%L,%L,%L,100)', b, v, me), '%another customer%');
  insert into public.sales (customer_id, vehicle_id, salesperson_id, selling_price) values (a, v, me, 100) returning id into s;
  assert (select status from public.vehicles where id = v) = 'sold', 'car sold';
  assert (select status from public.reservations where id = r) = 'converted', 'converted';
  assert (select payment_status from public.sales where id = s) = 'partially_paid', 'deposit counted';
  perform public.expect_rule(format('insert into public.sale_payments (sale_id, amount, method) values (%L, 71, %L)', s, 'cash'), '%balance%');
  insert into public.sale_payments (sale_id, amount, method) values (s, 70, 'mobile_money');
  assert (select payment_status from public.sales where id = s) = 'paid', 'paid';
  update public.sale_payments set voided_at = now(), void_reason = 'typo' where sale_id = s and amount = 70;
  assert (select payment_status from public.sales where id = s) = 'partially_paid', 'void';
  perform public.expect_denied(format('update public.sales set selling_price = 1 where id = %L', s));
  perform public.expect_denied(format('delete from public.sales where id = %L', s));

  perform public.sign_in(4);
  perform public.expect_denied(format(res, a, w, now() + interval '1 day'));
  perform public.expect_denied(format('select public.refund_sale(%L, %L)', s, 'x'));
  assert (select count(*) from public.sales) = 0, 'not the rep''s sale';

  perform public.sign_in(2);
  perform public.refund_sale(s, 'returned');
  assert (select status from public.vehicles where id = v) = 'available', 'back on sale';
  assert (select count(*) from public.sales where id = s) = 1, 'history kept';
  insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price)
    values (a, w, now() + interval '1 day', 100) returning id into r;
  update public.reservations set status = 'cancelled' where id = r;
  assert (select status from public.vehicles where id = w) = 'available', 'cancel releases';
  insert into public.reservations (customer_id, vehicle_id, expires_at, agreed_price)
    values (a, w, now() + interval '1 day', 100) returning id into r;
end $$;
reset role;
-- pretend time has passed
alter table public.reservations disable trigger user;
update public.reservations set reserved_at = now() - interval '2 days', expires_at = now() - interval '1 day' where status = 'pending';
alter table public.reservations enable trigger user;
select public.expire_reservations();
do $$ begin
  assert (select status from public.vehicles where reference = 'S2') = 'available', 'expiry releases';
end $$;
