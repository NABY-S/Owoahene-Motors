select public.sign_in(2);
set role authenticated;
do $$
declare r text; n int;
begin
  perform public.sign_in(2);
  foreach r in array array['inventory','sales','revenue','enquiries','appointments','brands','models',
    'salespeople','conversion','most_viewed','most_enquired','stock_brands','stock_categories']
  loop
    assert jsonb_typeof(public.run_report(r, '2000-01-01', '2100-01-01')::jsonb) = 'array', r;
  end loop;
  assert jsonb_array_length(public.run_report('sales', '2000-01-01', '2100-01-01')::jsonb) > 0, 'has sales';
  -- the only sale was refunded, so it must not count as revenue
  assert jsonb_array_length(public.run_report('revenue', '2000-01-01', '2100-01-01')::jsonb) = 0, 'refunds excluded';
  assert (select count(*) from public.notifications) > 0, 'manager was notified';
  assert not exists (select 1 from public.notifications where recipient_id <> auth.uid()), 'only own';
  perform public.expect_denied($q$select public.update_staff('00000000-0000-0000-0000-000000000004','manager',true)$q$);

  perform public.sign_in(4);
  perform public.expect_denied($q$select public.run_report('sales','2000-01-01','2100-01-01')$q$);

  perform public.sign_in(5);
  insert into public.site_settings (key, value, is_public) values ('business', '{}', true);
  perform public.expect_denied($q$insert into public.site_settings (key, value) values ('other', '{}')$q$);

  perform public.sign_in(1);
  perform public.expect_rule($q$select public.update_staff('00000000-0000-0000-0000-000000000001','manager',true)$q$, '%your own%');
  perform public.update_staff('00000000-0000-0000-0000-000000000004', 'sales_rep', false);
  assert exists (select 1 from public.audit_logs where table_name = 'profiles'
    and actor_id = auth.uid() and action = 'UPDATE'), 'staff change recorded';
  perform public.update_staff('00000000-0000-0000-0000-000000000004', 'sales_rep', true);
end $$;
reset role;
