-- Reference numbers, publishing rules, and atomic inventory operations.
create sequence public.vehicle_reference_seq;
grant usage on sequence public.vehicle_reference_seq to authenticated, service_role;
alter table public.vehicles
  alter column reference set default 'OM-' || lpad(nextval('public.vehicle_reference_seq')::text, 4, '0');

insert into public.colours (name) values ('Black'), ('White'), ('Silver'), ('Grey'), ('Red'), ('Blue');
insert into public.vehicle_categories (name) values ('Luxury'), ('Family'), ('Commercial'), ('Sports');
insert into public.feature_categories (name) values ('Safety'), ('Comfort'), ('Technology'), ('Exterior');
insert into public.vehicle_features (category_id, name)
  select c.id, f.name from (values ('Safety','Reverse camera'), ('Safety','Parking sensors'),
    ('Comfort','Leather seats'), ('Comfort','Air conditioning'), ('Technology','Bluetooth'),
    ('Technology','Navigation'), ('Exterior','Sunroof'), ('Exterior','Alloy wheels')
  ) f(category, name) join public.feature_categories c on c.name = f.category;

create function private.check_publication() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.publication_status = 'published' then
    if new.price is null then
      raise exception 'A price is required before publishing' using errcode = 'P0001';
    end if;
    new.published_at = coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;
create trigger check_publication before insert or update on public.vehicles
  for each row execute function private.check_publication();

-- SECURITY INVOKER (default): Row Level Security applies to everything below.
create function public.save_vehicle(vehicle_id uuid, details jsonb, secret jsonb, features uuid[])
returns uuid language plpgsql set search_path = '' as $$
declare
  r public.vehicles;
  target uuid := vehicle_id;
  cols text;
begin
  -- Only these keys may be set here; status and publishing have their own actions.
  select string_agg(quote_ident(column_name), ', ') into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = 'vehicles' and details ? column_name::text
      and column_name not in ('id', 'reference', 'status', 'publication_status', 'published_at',
        'is_featured', 'created_at', 'updated_at');
  r := jsonb_populate_record(null::public.vehicles, details);
  if target is null then
    target := gen_random_uuid();
    r.reference := 'OM-' || lpad(nextval('public.vehicle_reference_seq')::text, 4, '0');
    r.slug := coalesce(nullif(r.slug, ''), 'vehicle') || '-' || lower(r.reference);
    execute format('insert into public.vehicles (id, reference, %s) select $1, $2, %s from (select ($3).*) s',
      cols, cols) using target, r.reference, r;
  else
    cols := (select string_agg(c, ', ') from unnest(string_to_array(cols, ', ')) c where c <> 'slug');
    execute format('update public.vehicles set (%s) = (select %s from (select ($1).*) s) where id = $2',
      cols, cols) using r, target;
    if not found then raise exception 'Vehicle not found or not allowed' using errcode = '42501'; end if;
  end if;

  insert into public.vehicle_private (vehicle_id, vin, acquisition_cost, internal_notes)
    values (target, secret ->> 'vin', (secret ->> 'acquisition_cost')::numeric, secret ->> 'internal_notes')
    on conflict on constraint vehicle_private_vehicle_id_key do update
      set vin = excluded.vin, acquisition_cost = excluded.acquisition_cost,
          internal_notes = excluded.internal_notes;

  delete from public.vehicle_feature_assignments a where a.vehicle_id = target;
  insert into public.vehicle_feature_assignments (vehicle_id, feature_id)
    select target, f from unnest(features) f;
  return target;
end;
$$;

create function public.duplicate_vehicle(source uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  r public.vehicles;
begin
  select * into r from public.vehicles where id = source;
  if not found then raise exception 'Vehicle not found'; end if;
  r.id := gen_random_uuid();
  r.reference := 'OM-' || lpad(nextval('public.vehicle_reference_seq')::text, 4, '0');
  r.slug := regexp_replace(r.slug, '-om-\d+$', '') || '-' || lower(r.reference);
  r.status := 'available';
  r.publication_status := 'draft';
  r.published_at := null;
  r.is_featured := false;
  r.created_at := now();
  r.updated_at := now();
  insert into public.vehicles select (r).*;
  insert into public.vehicle_feature_assignments (vehicle_id, feature_id)
    select r.id, feature_id from public.vehicle_feature_assignments where vehicle_id = source;
  return r.id;
end;
$$;

create function public.set_primary_image(image uuid) returns void
language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select vehicle_id into v from public.vehicle_images where id = image;
  update public.vehicle_images set is_primary = false where vehicle_id = v and is_primary;
  update public.vehicle_images set is_primary = true where id = image;
end;
$$;

create function public.move_image(image uuid, step int) returns void
language plpgsql set search_path = '' as $$
declare v uuid; ids uuid[]; i int; j int;
begin
  select vehicle_id into v from public.vehicle_images where id = image;
  select array_agg(id order by position, created_at, id) into ids
    from public.vehicle_images where vehicle_id = v;
  i := array_position(ids, image);
  j := i + sign(step)::int;
  if i is null or j < 1 or j > array_length(ids, 1) then return; end if;
  ids[i] := ids[j];
  ids[j] := image;
  update public.vehicle_images m set position = o.n
    from unnest(ids) with ordinality o(id, n) where m.id = o.id;
end;
$$;

revoke execute on function public.save_vehicle(uuid, jsonb, jsonb, uuid[]),
  public.duplicate_vehicle(uuid), public.set_primary_image(uuid), public.move_image(uuid, int)
  from public, anon;
grant execute on function public.save_vehicle(uuid, jsonb, jsonb, uuid[]),
  public.duplicate_vehicle(uuid), public.set_primary_image(uuid), public.move_image(uuid, int)
  to authenticated;
