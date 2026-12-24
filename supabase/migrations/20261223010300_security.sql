-- Access rules for every table, plus triggers and indexes.
do $$
declare t record;
begin
  for t in select tablename as name from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.name);
    execute format('revoke all on public.%I from anon, authenticated', t.name);
    execute format('grant all on public.%I to service_role', t.name);
    if t.name <> 'audit_logs' then
      execute format('create trigger touch before update on public.%I
        for each row execute function private.set_updated_at()', t.name);
    end if;
  end loop;

  -- Catalogue lists: anyone reads, inventory staff write.
  foreach t.name in array array['vehicle_brands', 'vehicle_models', 'vehicle_categories',
    'vehicle_body_types', 'fuel_types', 'transmission_types', 'drivetrain_types',
    'vehicle_conditions', 'colours', 'feature_categories', 'vehicle_features']
  loop
    execute format('grant select on public.%I to anon, authenticated', t.name);
    execute format('grant insert, update, delete on public.%I to authenticated', t.name);
    execute format('create policy read_all on public.%I for select using (true)', t.name);
    execute format('create policy manage on public.%I for all to authenticated
      using (private.has_permission(''inventory.manage''))
      with check (private.has_permission(''inventory.manage''))', t.name);
  end loop;
end $$;

grant usage on schema private to anon, authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.is_staff(), private.has_permission(text) to anon, authenticated;

-- Staff and audit. Staff accounts are only created or changed by trusted server code.
grant select on public.roles, public.permissions, public.role_permissions,
  public.profiles, public.audit_logs to authenticated;
create policy staff_read on public.roles for select to authenticated using (private.is_staff());
create policy staff_read on public.permissions for select to authenticated using (private.is_staff());
create policy staff_read on public.role_permissions for select to authenticated using (private.is_staff());
create policy own_or_admin on public.profiles for select to authenticated
  using ((id = auth.uid() and is_active) or private.has_permission('staff.manage'));
create policy auditors on public.audit_logs for select to authenticated
  using (private.has_permission('audit.view'));

-- Vehicles. Nobody deletes a vehicle; it is archived.
grant select on public.vehicles, public.vehicle_images, public.vehicle_feature_assignments to anon;
grant select, insert, update on public.vehicles to authenticated;
grant select, insert, update, delete on public.vehicle_images,
  public.vehicle_feature_assignments, public.vehicle_private to authenticated;
create policy public_published on public.vehicles for select
  using (publication_status = 'published' and status <> 'archived');
create policy staff_read on public.vehicles for select to authenticated using (private.is_staff());
create policy inventory_insert on public.vehicles for insert to authenticated
  with check (private.has_permission('inventory.manage'));
create policy inventory_update on public.vehicles for update to authenticated
  using (private.has_permission('inventory.manage'))
  with check (private.has_permission('inventory.manage'));
-- The subquery is itself filtered by the vehicle policies above.
create policy visible_vehicle on public.vehicle_images for select
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy visible_vehicle on public.vehicle_feature_assignments for select
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id));
create policy manage on public.vehicle_images for all to authenticated
  using (private.has_permission('inventory.manage'))
  with check (private.has_permission('inventory.manage'));
create policy manage on public.vehicle_feature_assignments for all to authenticated
  using (private.has_permission('inventory.manage'))
  with check (private.has_permission('inventory.manage'));
create policy manage on public.vehicle_private for all to authenticated
  using (private.has_permission('inventory.manage'))
  with check (private.has_permission('inventory.manage'));

create function public.set_vehicle_featured(vehicle uuid, featured boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (private.has_permission('content.manage') or private.has_permission('inventory.manage')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.vehicles set is_featured = featured where id = vehicle;
end;
$$;
revoke execute on function public.set_vehicle_featured(uuid, boolean) from public, anon;
grant execute on function public.set_vehicle_featured(uuid, boolean) to authenticated;

-- CRM. Public forms will write through the server, so visitors get no direct access.
grant select, insert, update on public.customers, public.enquiries, public.appointments to authenticated;
grant select, insert on public.enquiry_activities to authenticated;
create policy all_crm on public.enquiries for all to authenticated
  using (private.has_permission('crm.all')) with check (private.has_permission('crm.all'));
create policy assigned on public.enquiries for select to authenticated
  using (assigned_to = auth.uid() and private.has_permission('crm.assigned'));
create policy assigned_update on public.enquiries for update to authenticated
  using (assigned_to = auth.uid() and private.has_permission('crm.assigned'))
  with check (assigned_to = auth.uid());
create policy all_crm on public.appointments for all to authenticated
  using (private.has_permission('crm.all')) with check (private.has_permission('crm.all'));
create policy assigned on public.appointments for select to authenticated
  using (assigned_to = auth.uid() and private.has_permission('crm.assigned'));
create policy assigned_update on public.appointments for update to authenticated
  using (assigned_to = auth.uid() and private.has_permission('crm.assigned'))
  with check (assigned_to = auth.uid());
create policy all_crm on public.customers for all to authenticated
  using (private.has_permission('crm.all')) with check (private.has_permission('crm.all'));
create policy linked on public.customers for select to authenticated
  using (private.has_permission('crm.assigned') and (
    exists (select 1 from public.enquiries e where e.customer_id = customers.id and e.assigned_to = auth.uid())
    or exists (select 1 from public.appointments a where a.customer_id = customers.id and a.assigned_to = auth.uid())));
create policy read_visible on public.enquiry_activities for select to authenticated
  using (exists (select 1 from public.enquiries e where e.id = enquiry_id));
create policy add_own on public.enquiry_activities for insert to authenticated
  with check (author_id = auth.uid()
    and exists (select 1 from public.enquiries e where e.id = enquiry_id));

-- Reservations and sales. No deletes: history is kept.
grant select, insert, update on public.reservations, public.sales, public.sale_payments to authenticated;
create policy manage on public.reservations for all to authenticated
  using (private.has_permission('sales.manage')) with check (private.has_permission('sales.manage'));
create policy own on public.reservations for select to authenticated
  using (assigned_to = auth.uid() and private.is_staff());
create policy manage on public.sales for all to authenticated
  using (private.has_permission('sales.manage')) with check (private.has_permission('sales.manage'));
create policy own on public.sales for select to authenticated
  using (salesperson_id = auth.uid() and private.is_staff());
create policy manage on public.sale_payments for all to authenticated
  using (private.has_permission('sales.manage')) with check (private.has_permission('sales.manage'));

grant select, update (read_at) on public.notifications to authenticated;
create policy own_read on public.notifications for select to authenticated
  using (recipient_id = auth.uid() and private.is_staff());
create policy own_update on public.notifications for update to authenticated
  using (recipient_id = auth.uid() and private.is_staff()) with check (recipient_id = auth.uid());

-- Website content.
grant select on public.testimonials, public.website_content, public.site_settings to anon;
grant select, insert, update, delete on public.testimonials, public.website_content,
  public.site_settings to authenticated;
create policy published on public.testimonials for select using (is_published);
create policy published on public.website_content for select using (is_published);
create policy public_keys on public.site_settings for select using (is_public);
create policy manage on public.testimonials for all to authenticated
  using (private.has_permission('content.manage')) with check (private.has_permission('content.manage'));
create policy manage on public.website_content for all to authenticated
  using (private.has_permission('content.manage')) with check (private.has_permission('content.manage'));
create policy manage on public.site_settings for all to authenticated
  using (private.has_permission('settings.manage')) with check (private.has_permission('settings.manage'));

do $$
declare t text;
begin
  foreach t in array array['profiles', 'role_permissions', 'vehicles', 'vehicle_private', 'customers',
    'enquiries', 'appointments', 'reservations', 'sales', 'sale_payments', 'site_settings', 'website_content']
  loop
    execute format('create trigger audit after insert or update or delete on public.%I
      for each row execute function private.audit()', t);
  end loop;
end $$;

create index on public.vehicles (publication_status, status, created_at desc);
create index on public.vehicles (model_id);
create index on public.vehicles (price);
create index on public.vehicle_images (vehicle_id, position);
create index on public.enquiries (assigned_to, status);
create index on public.enquiries (customer_id);
create index on public.enquiries (vehicle_id);
create index on public.enquiry_activities (enquiry_id);
create index on public.appointments (starts_at);
create index on public.appointments (assigned_to);
create index on public.appointments (customer_id);
create index on public.reservations (customer_id);
create index on public.sales (sold_at);
create index on public.sales (salesperson_id);
create index on public.sale_payments (sale_id);
create index on public.notifications (recipient_id, created_at desc);

insert into public.vehicle_body_types (name) values ('Sedan'), ('SUV'), ('Pickup'), ('Hatchback'), ('Coupe');
insert into public.fuel_types (name) values ('Petrol'), ('Diesel'), ('Hybrid'), ('Electric');
insert into public.transmission_types (name) values ('Automatic'), ('Manual');
insert into public.drivetrain_types (name) values ('FWD'), ('RWD'), ('AWD'), ('4WD');
insert into public.vehicle_conditions (name) values ('Brand New'), ('Foreign Used'), ('Ghana Used');
insert into public.vehicle_brands (name) values
  ('Toyota'), ('Mercedes-Benz'), ('BMW'), ('Porsche'), ('Land Rover'), ('Jeep'), ('Ford');
insert into public.vehicle_models (brand_id, name)
  select b.id, m.name from (values
    ('Toyota','Corolla'), ('Toyota','Camry'), ('Toyota','Prado'), ('Toyota','Land Cruiser'),
    ('Toyota','Hilux'), ('Toyota','RAV4'), ('Mercedes-Benz','C-Class'), ('Mercedes-Benz','E-Class'),
    ('Mercedes-Benz','S-Class'), ('Mercedes-Benz','GLC'), ('Mercedes-Benz','GLE'),
    ('Mercedes-Benz','G-Class'), ('BMW','3 Series'), ('BMW','5 Series'), ('BMW','7 Series'),
    ('BMW','X3'), ('BMW','X5'), ('BMW','X6'), ('Porsche','Panamera'),
    ('Land Rover','Range Rover Sport'), ('Jeep','Wagoneer'), ('Ford','F-150 Raptor')
  ) m(brand, name) join public.vehicle_brands b on b.name = m.brand;
