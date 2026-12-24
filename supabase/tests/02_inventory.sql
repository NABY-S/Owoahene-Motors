set role authenticated;
do $$
declare v uuid; copy uuid; m uuid; img uuid;
begin
  perform public.sign_in(3);
  select id into m from public.vehicle_models limit 1;
  v := public.save_vehicle(null, jsonb_build_object('model_id', m, 'year', 2021, 'slug', 'test-car',
    'publication_status', 'published'), '{"vin":"ABC","acquisition_cost":10}', '{}');
  assert (select publication_status = 'draft' and reference like 'OM-%' from public.vehicles where id = v),
    'new vehicles start as drafts';
  begin
    update public.vehicles set publication_status = 'published' where id = v;
    raise exception 'published without price';
  exception when raise_exception then
    if sqlerrm not like 'A price is required%' then raise; end if;
  end;
  perform public.save_vehicle(v, '{"price": 5000, "trim": "S"}', '{}', '{}');
  assert (select price = 5000 and model_id = m from public.vehicles where id = v), 'partial update';
  copy := public.duplicate_vehicle(v);
  assert (select price = 5000 and status = 'available' and publication_status = 'draft'
    from public.vehicles where id = copy), 'duplicate';
  insert into storage.objects (bucket_id, name) values ('vehicle-media', 'x/1.jpg');
  insert into public.vehicle_images (vehicle_id, storage_path, position, is_primary)
    values (v, 'x/1.jpg', 1, true), (v, 'x/2.jpg', 2, false);
  select id into img from public.vehicle_images where storage_path = 'x/2.jpg';
  perform public.set_primary_image(img);
  perform public.move_image(img, -1);
  assert (select is_primary and position = 1 from public.vehicle_images where id = img), 'order';

  perform public.sign_in(4);
  perform public.expect_denied(format('select public.save_vehicle(null, %L, %L, %L)',
    jsonb_build_object('model_id', m, 'year', 2021), '{}', '{}'));
  perform public.expect_denied(format('select public.save_vehicle(%L, %L, %L, %L)', v, '{"price":1}', '{}', '{}'));
  perform public.expect_denied($q$insert into storage.objects (bucket_id, name) values ('vehicle-media', 'y')$q$);
end $$;
set role anon;
do $$ begin
  assert (select count(*) from storage.objects) = 0, 'draft photos are hidden from visitors';
end $$;
reset role;
