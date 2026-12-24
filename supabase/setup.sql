-- Owoahene Motors: complete database setup, for a NEW and EMPTY Supabase test project.
-- Paste the whole file into the Supabase SQL Editor and press Run, once.
-- It runs as one step: if anything fails, nothing is changed.
-- Generated from supabase/migrations by "npm run db:bundle". Do not edit by hand.
begin;

-- ===== 20261223000000_baseline.sql =====
-- Baseline: shared building blocks only. Business tables arrive with their modules.
create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ===== 20261223010000_access.sql =====
-- Staff, roles, permissions, audit log.
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles on delete cascade,
  permission_id uuid not null references public.permissions on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role_id, permission_id)
);
create table public.profiles (
  id uuid primary key references auth.users on delete restrict,
  role_id uuid not null references public.roles,
  full_name text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id uuid,
  changed_columns text[],
  created_at timestamptz not null default now()
);
create index on public.profiles (role_id);
create index on public.audit_logs (created_at desc);

insert into public.roles (code, name) values
  ('super_admin', 'Super Administrator'), ('manager', 'Dealership Manager'),
  ('inventory_manager', 'Inventory Manager'), ('sales_rep', 'Sales Representative'),
  ('content_manager', 'Content Manager');
insert into public.permissions (code)
  select unnest(array['inventory.manage', 'crm.all', 'crm.assigned', 'sales.manage',
    'reports.view', 'content.manage', 'staff.manage', 'settings.manage', 'audit.view']);
insert into public.role_permissions (role_id, permission_id)
  select r.id, p.id from public.roles r join public.permissions p on
    r.code = 'super_admin'
    or (r.code = 'manager' and p.code in
      ('inventory.manage', 'crm.all', 'sales.manage', 'reports.view'))
    or (r.code = 'inventory_manager' and p.code = 'inventory.manage')
    or (r.code = 'sales_rep' and p.code = 'crm.assigned')
    or (r.code = 'content_manager' and p.code = 'content.manage');

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active);
$$;

create function private.has_permission(wanted text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles u
    join public.role_permissions rp on rp.role_id = u.role_id
    join public.permissions p on p.id = rp.permission_id
    where u.id = auth.uid() and u.is_active and p.code = wanted
  );
$$;

-- Records which columns changed, not their values, to keep customer data out of the log.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  new_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
begin
  insert into public.audit_logs (actor_id, action, table_name, record_id, changed_columns)
  values (
    auth.uid(), tg_op, tg_table_name,
    coalesce(new_row ->> 'id', old_row ->> 'id')::uuid,
    case when tg_op = 'UPDATE' then array(
      select key from jsonb_each(new_row) where value is distinct from old_row -> key
    ) end
  );
  return null;
end;
$$;

-- ===== 20261223010100_inventory.sql =====
-- Vehicle catalogue and stock.
do $$
declare t text;
begin
  foreach t in array array['vehicle_brands', 'vehicle_categories', 'vehicle_body_types', 'fuel_types',
    'transmission_types', 'drivetrain_types', 'vehicle_conditions', 'colours', 'feature_categories']
  loop
    execute format('create table public.%I (
      id uuid primary key default gen_random_uuid(),
      name text not null unique,
      is_active boolean not null default true,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now())', t);
  end loop;
end $$;

create table public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.vehicle_brands,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, name)
);
create table public.vehicle_features (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.feature_categories,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, name)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  model_id uuid not null references public.vehicle_models,
  trim text,
  generation text,
  year int not null check (year between 1950 and 2100),
  category_id uuid references public.vehicle_categories,
  body_type_id uuid references public.vehicle_body_types,
  condition_id uuid references public.vehicle_conditions,
  fuel_type_id uuid references public.fuel_types,
  transmission_id uuid references public.transmission_types,
  drivetrain_id uuid references public.drivetrain_types,
  exterior_colour_id uuid references public.colours,
  interior_colour_id uuid references public.colours,
  registration_status text,
  import_origin text,
  customs_status text,
  engine_cc int check (engine_cc >= 0),
  engine_configuration text,
  cylinders int check (cylinders >= 0),
  horsepower int check (horsepower >= 0),
  torque_nm int check (torque_nm >= 0),
  mileage_km int check (mileage_km >= 0),
  seats int check (seats > 0),
  doors int check (doors > 0),
  steering text check (steering in ('left', 'right')),
  upholstery text,
  interior_condition text,
  exterior_condition text,
  mechanical_condition text,
  extra_specs jsonb not null default '{}',
  price numeric(14,2) check (price >= 0),
  previous_price numeric(14,2) check (previous_price >= 0),
  currency text not null default 'GHS' check (currency in ('GHS', 'USD')),
  is_negotiable boolean not null default false,
  headline text,
  short_description text,
  description text,
  video_url text,
  seo_title text,
  seo_description text,
  is_featured boolean not null default false,
  status text not null default 'available'
    check (status in ('available', 'reserved', 'pending_sale', 'sold', 'archived')),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'unpublished')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Staff-only figures live apart: Row Level Security hides rows, not columns.
create table public.vehicle_private (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null unique references public.vehicles on delete cascade,
  vin text unique,
  acquisition_cost numeric(14,2) check (acquisition_cost >= 0),
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles on delete cascade,
  storage_path text not null unique,
  gallery_category text,
  caption text,
  position int not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_primary_image on public.vehicle_images (vehicle_id) where is_primary;
create table public.vehicle_feature_assignments (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles on delete cascade,
  feature_id uuid not null references public.vehicle_features,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, feature_id)
);

-- ===== 20261223010200_business.sql =====
-- Customers, enquiries, appointments, reservations, sales, content.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email text,
  created_by uuid references public.profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers,
  vehicle_id uuid references public.vehicles,
  enquiry_type text not null default 'general',
  message text check (char_length(message) <= 4000),
  assigned_to uuid references public.profiles,
  follow_up_at timestamptz,
  status text not null default 'new' check (status in ('new', 'contacted', 'interested',
    'viewing_scheduled', 'negotiation', 'converted', 'not_interested', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.enquiry_activities (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries on delete cascade,
  author_id uuid references public.profiles,
  note text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers,
  vehicle_id uuid not null references public.vehicles,
  kind text not null check (kind in ('viewing', 'test_drive')),
  starts_at timestamptz not null,
  assigned_to uuid references public.profiles,
  status text not null default 'pending' check (status in
    ('pending', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'no_show')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers,
  vehicle_id uuid not null references public.vehicles,
  enquiry_id uuid references public.enquiries,
  reserved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  agreed_price numeric(14,2) not null check (agreed_price >= 0),
  currency text not null default 'GHS' check (currency in ('GHS', 'USD')),
  deposit_amount numeric(14,2) not null default 0 check (deposit_amount >= 0),
  deposit_status text not null default 'none' check (deposit_status in
    ('none', 'due', 'received', 'refunded')),
  assigned_to uuid references public.profiles,
  status text not null default 'pending' check (status in
    ('pending', 'active', 'deposit_received', 'expired', 'cancelled', 'converted')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at > reserved_at)
);
create unique index one_open_reservation on public.reservations (vehicle_id)
  where status in ('pending', 'active', 'deposit_received');
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers,
  vehicle_id uuid not null references public.vehicles,
  reservation_id uuid unique references public.reservations,
  salesperson_id uuid not null references public.profiles,
  selling_price numeric(14,2) not null check (selling_price >= 0),
  currency text not null default 'GHS' check (currency in ('GHS', 'USD')),
  sold_at timestamptz not null default now(),
  payment_status text not null default 'unpaid' check (payment_status in
    ('unpaid', 'partially_paid', 'paid', 'refunded')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_live_sale on public.sales (vehicle_id) where payment_status <> 'refunded';
create table public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales,
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('cash', 'bank_transfer', 'mobile_money', 'other')),
  transaction_reference text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles on delete cascade,
  kind text not null,
  title text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  quote text not null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.website_content (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.site_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ===== 20261223010300_security.sql =====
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

-- ===== 20261223020000_inventory_ops.sql =====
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

-- ===== 20261223020100_storage.sql =====
-- Private photo bucket. Pages show photos through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('vehicle-media', 'vehicle-media', false, 4194304, array['image/jpeg', 'image/png', 'image/webp']);

create policy vehicle_media_manage on storage.objects for all to authenticated
  using (bucket_id = 'vehicle-media' and private.has_permission('inventory.manage'))
  with check (bucket_id = 'vehicle-media' and private.has_permission('inventory.manage'));
-- Visitors: only photos of published vehicles (vehicle_images is filtered by its own policies).
create policy vehicle_media_read on storage.objects for select
  using (bucket_id = 'vehicle-media'
    and exists (select 1 from public.vehicle_images i where i.storage_path = objects.name));

-- ===== 20261223030000_crm.sql =====
-- Website requests, scheduling rules and CRM safeguards.
create table public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.form_submissions enable row level security;
revoke all on public.form_submissions from anon, authenticated;
grant all on public.form_submissions to service_role;
create index on public.form_submissions (ip_hash, created_at);
create index on public.form_submissions (phone, created_at);
create index on public.customers (phone);

-- Only trusted server code may call this. It is all-or-nothing.
create function public.submit_request(
  kind text, full_name text, phone text, email text, message text,
  vehicle uuid, starts timestamptz, ip text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  customer uuid;
  known public.customers;
  enquiry uuid;
  local_start timestamp := starts at time zone 'Africa/Accra';
begin
  perform pg_advisory_xact_lock(hashtext('submit:' || ip));
  if (select count(*) from public.form_submissions s
        where s.ip_hash = ip and s.created_at > now() - interval '10 minutes') >= 5
    or (select count(*) from public.form_submissions s
        where s.phone = submit_request.phone and s.created_at > now() - interval '1 day') >= 8
  then
    raise exception 'Too many requests. Please call us instead.' using errcode = 'P0001';
  end if;
  insert into public.form_submissions (ip_hash, phone) values (ip, phone);

  if vehicle is not null and not exists (select 1 from public.vehicles v
      where v.id = vehicle and v.publication_status = 'published' and v.status = 'available') then
    raise exception 'That car is no longer available.' using errcode = 'P0001';
  end if;
  if kind in ('viewing', 'test_drive') then
    if vehicle is null or starts is null then
      raise exception 'Choose a date and time.' using errcode = 'P0001';
    end if;
    if starts < now() + interval '1 hour' or starts > now() + interval '60 days' then
      raise exception 'Choose a time in the next 60 days.' using errcode = 'P0001';
    end if;
    if extract(isodow from local_start) = 7 or local_start::time < '08:00'
        or local_start::time > '16:00' or extract(minute from local_start) not in (0, 30) then
      raise exception 'Visits are Monday to Saturday, starting 8:00 to 16:00, on the hour or half hour.'
        using errcode = 'P0001';
    end if;
  elsif kind <> 'general' then
    raise exception 'Unknown request';
  end if;

  -- Match on phone, but never let a website visitor overwrite an existing record.
  select * into known from public.customers c where c.phone = submit_request.phone
    order by c.created_at limit 1;
  customer := known.id;
  if customer is null then
    insert into public.customers (full_name, phone, email) values (full_name, phone, email)
      returning id into customer;
  end if;

  insert into public.enquiries (customer_id, vehicle_id, enquiry_type, message)
    values (customer, vehicle, kind, message) returning id into enquiry;
  if known.id is not null and (lower(known.full_name) <> lower(full_name)
      or coalesce(email, '') not in ('', coalesce(known.email, ''))) then
    insert into public.enquiry_activities (enquiry_id, note)
      values (enquiry, 'Sent from the website as: ' || full_name || coalesce(' <' || email || '>', ''));
  end if;
  if kind <> 'general' then
    insert into public.appointments (customer_id, vehicle_id, kind, starts_at, notes)
      values (customer, vehicle, kind, starts, message);
  end if;
end;
$$;
revoke execute on function public.submit_request(text,text,text,text,text,uuid,timestamptz,text)
  from public, anon, authenticated;
grant execute on function public.submit_request(text,text,text,text,text,uuid,timestamptz,text)
  to service_role;

create function private.can_take_crm(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles u
    join public.role_permissions rp on rp.role_id = u.role_id
    join public.permissions p on p.id = rp.permission_id
    where u.id = person and u.is_active and p.code in ('crm.all', 'crm.assigned'));
$$;

-- Without this, a representative could repoint their record at another customer to read them.
create function private.guard_crm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not private.has_permission('crm.all')
      and (new.customer_id <> old.customer_id or new.vehicle_id is distinct from old.vehicle_id
        or new.assigned_to is distinct from old.assigned_to) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if new.assigned_to is not null
      and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
      and not private.can_take_crm(new.assigned_to) then
    raise exception 'That person cannot take customer work.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger guard_crm before insert or update on public.enquiries
  for each row execute function private.guard_crm();
create trigger guard_crm before insert or update on public.appointments
  for each row execute function private.guard_crm();

-- One-hour visits: no two confirmed visits may overlap for a car or a staff member.
create function private.check_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.status in ('completed', 'cancelled', 'no_show') and
        (new.status <> old.status or new.starts_at <> old.starts_at) then
      raise exception 'This appointment is already closed.' using errcode = 'P0001';
    end if;
    if new.status in ('completed', 'no_show') and new.status <> old.status
        and (old.status = 'pending' or new.starts_at > now()) then
      raise exception 'Attendance can be recorded after a confirmed visit has started.'
        using errcode = 'P0001';
    end if;
    if new.starts_at <> old.starts_at and new.starts_at < now() then
      raise exception 'Choose a future time.' using errcode = 'P0001';
    end if;
  end if;
  if new.status in ('pending', 'confirmed', 'rescheduled') then
    perform pg_advisory_xact_lock(hashtext('appointments'));
    if exists (select 1 from public.appointments a
      where a.id <> new.id and a.status in ('confirmed', 'rescheduled')
        and a.starts_at > new.starts_at - interval '1 hour'
        and a.starts_at < new.starts_at + interval '1 hour'
        and (a.vehicle_id = new.vehicle_id or a.assigned_to = new.assigned_to)) then
      raise exception 'That time is already booked. Choose another.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger check_appointment before insert or update on public.appointments
  for each row execute function private.check_appointment();

create function private.log_enquiry_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> old.status then
    insert into public.enquiry_activities (enquiry_id, author_id, note)
      values (new.id, auth.uid(), 'Status: ' || replace(old.status, '_', ' ') || ' → ' || replace(new.status, '_', ' '));
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.enquiry_activities (enquiry_id, author_id, note)
      values (new.id, auth.uid(), 'Assigned to ' || coalesce(
        (select full_name from public.profiles where id = new.assigned_to), 'nobody'));
  end if;
  return null;
end;
$$;
create trigger log_change after update on public.enquiries
  for each row execute function private.log_enquiry_change();

-- Names for assignment menus, without opening up the profiles table.
create function public.list_assignees() returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.full_name from public.profiles u
  where private.is_staff() and private.can_take_crm(u.id)
    and (private.has_permission('crm.all') or u.id = auth.uid())
  order by u.full_name;
$$;
revoke execute on function public.list_assignees() from public, anon;
grant execute on function public.list_assignees() to authenticated;
revoke execute on function private.can_take_crm(uuid), private.guard_crm(),
  private.check_appointment(), private.log_enquiry_change() from public;

-- ===== 20261223040000_sales.sql =====
-- Reservations, sales and manual payments. The database keeps car availability in step.
alter table public.sale_payments add column voided_at timestamptz, add column void_reason text;
create index on public.reservations (status, expires_at);

-- Only deposit-free holds lapse on their own. A car with money paid on it is never
-- released automatically; staff see it as overdue and decide.
create function public.expire_reservations() returns void
language sql security definer set search_path = '' as $$
  update public.reservations set status = 'expired'
  where status in ('pending', 'active') and expires_at < now();
$$;
revoke execute on function public.expire_reservations() from public;
grant execute on function public.expire_reservations() to anon, authenticated, service_role;

create function private.check_reservation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare car text;
begin
  if tg_op = 'INSERT' then
    perform public.expire_reservations();
    select status into car from public.vehicles where id = new.vehicle_id for update;
    if new.status not in ('pending', 'active', 'deposit_received') or car <> 'available' then
      raise exception 'This car is not available to reserve.' using errcode = 'P0001';
    end if;
    if new.expires_at <= now() then
      raise exception 'The expiry must be in the future.' using errcode = 'P0001';
    end if;
  else
    if new.vehicle_id <> old.vehicle_id or new.customer_id <> old.customer_id then
      raise exception 'Cancel this reservation and make a new one instead.' using errcode = 'P0001';
    end if;
    if old.status in ('expired', 'cancelled', 'converted') and new.status <> old.status then
      raise exception 'This reservation is already closed.' using errcode = 'P0001';
    end if;
    if new.status = 'converted' and old.status <> 'converted'
        and not exists (select 1 from public.sales s where s.reservation_id = new.id) then
      raise exception 'Record the sale to convert a reservation.' using errcode = 'P0001';
    end if;
  end if;
  if new.deposit_status = 'received' then
    if new.deposit_amount <= 0 then
      raise exception 'Enter the deposit amount.' using errcode = 'P0001';
    end if;
    if new.status in ('pending', 'active') then new.status = 'deposit_received'; end if;
  elsif new.status = 'deposit_received' then
    raise exception 'Mark the deposit as received first.' using errcode = 'P0001';
  end if;
  if new.deposit_amount > new.agreed_price then
    raise exception 'The deposit cannot exceed the agreed price.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger check_reservation before insert or update on public.reservations
  for each row execute function private.check_reservation();

create function private.apply_reservation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.vehicles set status = 'reserved' where id = new.vehicle_id;
    update public.enquiries set status = 'converted' where id = new.enquiry_id;
  elsif new.status in ('expired', 'cancelled') and old.status <> new.status then
    update public.vehicles set status = 'available'
      where id = new.vehicle_id and status in ('reserved', 'pending_sale');
  end if;
  return null;
end;
$$;
create trigger apply_reservation after insert or update on public.reservations
  for each row execute function private.apply_reservation();

create function private.check_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
declare car text; hold public.reservations;
begin
  perform public.expire_reservations();
  select status into car from public.vehicles where id = new.vehicle_id for update;
  if car in ('sold', 'archived') then
    raise exception 'This car is already sold or archived.' using errcode = 'P0001';
  end if;
  select * into hold from public.reservations r
    where r.vehicle_id = new.vehicle_id and r.status in ('pending', 'active', 'deposit_received');
  if hold.id is not null and hold.customer_id <> new.customer_id then
    raise exception 'This car is reserved for another customer.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles p where p.id = new.salesperson_id and p.is_active) then
    raise exception 'Choose an active salesperson.' using errcode = 'P0001';
  end if;
  new.reservation_id := hold.id;
  new.payment_status := 'unpaid';
  return new;
end;
$$;
create trigger check_sale before insert on public.sales
  for each row execute function private.check_sale();

create function private.apply_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reservation_id is not null then
    update public.reservations set status = 'converted' where id = new.reservation_id;
    -- A deposit already received counts towards the price.
    insert into public.sale_payments (sale_id, amount, method, transaction_reference)
      select new.id, r.deposit_amount, 'other', 'Reservation deposit'
      from public.reservations r
      where r.id = new.reservation_id and r.deposit_status = 'received'
        and r.currency = new.currency and r.deposit_amount <= new.selling_price;
  end if;
  update public.vehicles set status = 'sold' where id = new.vehicle_id;
  return null;
end;
$$;
create trigger apply_sale after insert on public.sales
  for each row execute function private.apply_sale();

create function private.check_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sale public.sales; paid numeric;
begin
  select * into sale from public.sales where id = new.sale_id for update;
  if tg_op = 'INSERT' then
    if sale.payment_status = 'refunded' then
      raise exception 'This sale was refunded.' using errcode = 'P0001';
    end if;
    select coalesce(sum(amount), 0) into paid from public.sale_payments
      where sale_id = new.sale_id and voided_at is null;
    if paid + new.amount > sale.selling_price then
      raise exception 'That is more than the balance owed.' using errcode = 'P0001';
    end if;
  elsif old.voided_at is not null or new.amount <> old.amount or new.sale_id <> old.sale_id then
    raise exception 'Payments cannot be edited. Void it and record it again.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger check_payment before insert or update on public.sale_payments
  for each row execute function private.check_payment();

create function private.total_payments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.sales s set payment_status = (
    select case when coalesce(sum(p.amount), 0) >= s.selling_price then 'paid'
      when coalesce(sum(p.amount), 0) > 0 then 'partially_paid' else 'unpaid' end
    from public.sale_payments p where p.sale_id = s.id and p.voided_at is null)
  where s.id = new.sale_id and s.payment_status <> 'refunded';
  return null;
end;
$$;
create trigger total_payments after insert or update on public.sale_payments
  for each row execute function private.total_payments();

-- A refunded sale stays on record and the car goes back on sale.
create function public.refund_sale(sale uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare car uuid;
begin
  if not private.has_permission('sales.manage') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.sales set payment_status = 'refunded',
      notes = concat_ws(E'\n', notes, 'Refunded: ' || reason)
    where id = sale and payment_status <> 'refunded' returning vehicle_id into car;
  if car is null then
    raise exception 'Sale not found or already refunded.' using errcode = 'P0001';
  end if;
  update public.vehicles set status = 'available' where id = car;
end;
$$;
revoke execute on function public.refund_sale(uuid, text) from public, anon;
grant execute on function public.refund_sale(uuid, text) to authenticated;

-- Manual status buttons must not contradict the records.
create function private.check_vehicle_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare held boolean; sold boolean;
begin
  if new.status = old.status then return new; end if;
  held := exists (select 1 from public.reservations r where r.vehicle_id = new.id
    and r.status in ('pending', 'active', 'deposit_received'));
  sold := exists (select 1 from public.sales s where s.vehicle_id = new.id
    and s.payment_status <> 'refunded');
  if held and new.status not in ('reserved', 'pending_sale') then
    raise exception 'This car has a reservation. Cancel it or record the sale first.' using errcode = 'P0001';
  end if;
  if sold and new.status not in ('sold', 'archived') then
    raise exception 'This car has a sale record. Refund the sale first.' using errcode = 'P0001';
  end if;
  if new.status = 'reserved' and not held then
    raise exception 'Create a reservation to reserve this car.' using errcode = 'P0001';
  end if;
  if new.status = 'sold' and not sold then
    raise exception 'Record a sale to mark this car sold.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
-- "of status" keeps ordinary edits unaffected.
create trigger check_vehicle_status before update of status on public.vehicles
  for each row execute function private.check_vehicle_status();

revoke execute on function private.check_reservation(), private.apply_reservation(),
  private.check_sale(), private.apply_sale(), private.check_payment(),
  private.total_payments(), private.check_vehicle_status() from public;

-- Sales are history: after creation only notes change, and payments can only be voided.
revoke update on public.sales, public.sale_payments from authenticated;
grant update (notes) on public.sales to authenticated;
grant update (voided_at, void_reason) on public.sale_payments to authenticated;

-- Representatives may see the customers on their own reservations and sales.
create policy own_deals on public.customers for select to authenticated
  using (private.is_staff() and (
    exists (select 1 from public.reservations r where r.customer_id = customers.id and r.assigned_to = auth.uid())
    or exists (select 1 from public.sales s where s.customer_id = customers.id and s.salesperson_id = auth.uid())));

-- Expire on a timer where the scheduler extension is switched on.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('expire-reservations', '*/15 * * * *', 'select public.expire_reservations()');
  end if;
end $$;

-- ===== 20261223050000_operations.sql =====
-- Notifications, reports, view counts, website settings and staff safeguards.
alter table public.notifications add column link text, add column emailed_at timestamptz;
alter table public.profiles add column email_notifications boolean not null default false,
  add column email text;

create table public.vehicle_views (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles on delete cascade,
  day date not null default current_date,
  views int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, day)
);
alter table public.vehicle_views enable row level security;
revoke all on public.vehicle_views from anon, authenticated;
grant all on public.vehicle_views to service_role;

create function public.record_view(vehicle uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.vehicle_views (vehicle_id)
  select id from public.vehicles where id = vehicle and publication_status = 'published'
  on conflict (vehicle_id, day) do update set views = public.vehicle_views.views + 1;
$$;
revoke execute on function public.record_view(uuid) from public;
grant execute on function public.record_view(uuid) to anon, authenticated;

-- Notify everyone holding a permission (and optionally one named person), except whoever did it.
create function private.notify(wanted text, also uuid, kind text, title text, link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, kind, title, link)
  select u.id, kind, title, link from public.profiles u
  where u.is_active and u.id is distinct from auth.uid()
    and (u.id = also or exists (select 1 from public.role_permissions rp
      join public.permissions p on p.id = rp.permission_id
      where rp.role_id = u.role_id and p.code = wanted));
$$;

create function private.notify_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare car text;
begin
  if tg_table_name = 'enquiries' then
    if tg_op = 'INSERT' and new.enquiry_type = 'general' then
      perform private.notify('crm.all', new.assigned_to, 'enquiry', 'New enquiry', '/admin/enquiries/' || new.id);
    elsif tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
      perform private.notify('', new.assigned_to, 'enquiry', 'An enquiry was assigned to you', '/admin/enquiries/' || new.id);
    end if;
  elsif tg_table_name = 'appointments' then
    if tg_op = 'INSERT' then
      perform private.notify('crm.all', new.assigned_to, 'appointment', 'New visit request', '/admin/appointments');
    elsif new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
      perform private.notify('', new.assigned_to, 'appointment', 'A visit was assigned to you', '/admin/appointments');
    end if;
  elsif tg_table_name = 'reservations' then
    if tg_op = 'INSERT' or new.status <> old.status then
      perform private.notify('sales.manage', new.assigned_to, 'reservation',
        'Reservation ' || case when tg_op = 'INSERT' then 'created' else replace(new.status, '_', ' ') end,
        '/admin/reservations/' || new.id);
    end if;
  elsif tg_table_name = 'sales' then
    perform private.notify('sales.manage', new.salesperson_id, 'sale', 'Sale completed', '/admin/sales/' || new.id);
  elsif tg_table_name = 'vehicles' then
    if new.publication_status <> old.publication_status or (new.status = 'archived' and old.status <> 'archived') then
      car := new.reference;
      perform private.notify('inventory.manage', null, 'inventory',
        car || case when new.status = 'archived' then ' archived' else ' ' || new.publication_status end,
        '/admin/vehicles/' || new.id);
    end if;
  end if;
  return null;
end;
$$;
create trigger notify after insert or update on public.enquiries for each row execute function private.notify_change();
create trigger notify after insert or update on public.appointments for each row execute function private.notify_change();
create trigger notify after insert or update on public.reservations for each row execute function private.notify_change();
create trigger notify after insert on public.sales for each row execute function private.notify_change();
create trigger notify after update on public.vehicles for each row execute function private.notify_change();

-- Content managers may edit the public dealership details, and nothing else in settings.
create policy content_business on public.site_settings for all to authenticated
  using (key = 'business' and private.has_permission('content.manage'))
  with check (key = 'business' and private.has_permission('content.manage'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('site-media', 'site-media', true, 4194304, array['image/jpeg', 'image/png', 'image/webp']);
create policy site_media_manage on storage.objects for all to authenticated
  using (bucket_id = 'site-media' and private.has_permission('content.manage'))
  with check (bucket_id = 'site-media' and private.has_permission('content.manage'));

-- Staff changes go through here so they are checked and recorded against the person doing them.
create function public.update_staff(member uuid, new_role text, active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare role uuid; admin uuid;
begin
  if not private.has_permission('staff.manage') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if member = auth.uid() then
    raise exception 'You cannot change your own role or access.' using errcode = 'P0001';
  end if;
  select id into role from public.roles where code = new_role;
  if role is null then raise exception 'Unknown role.' using errcode = 'P0001'; end if;
  select id into admin from public.roles where code = 'super_admin';
  perform pg_advisory_xact_lock(hashtext('staff'));
  update public.profiles set role_id = role, is_active = active where id = member;
  if not exists (select 1 from public.profiles where role_id = admin and is_active) then
    raise exception 'At least one active administrator is needed.' using errcode = 'P0001';
  end if;
end;
$$;
create function public.set_email_notifications(wanted boolean) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set email_notifications = wanted where id = auth.uid() and is_active;
$$;
revoke execute on function public.update_staff(uuid, text, boolean),
  public.set_email_notifications(boolean) from public, anon;
grant execute on function public.update_staff(uuid, text, boolean),
  public.set_email_notifications(boolean) to authenticated;

-- One place for every report, so screens, charts and CSV files always agree.
-- Money is never added across currencies.
create function public.run_report(report text, date_from date, date_to date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  a timestamptz := date_from::timestamp at time zone 'Africa/Accra';
  b timestamptz := (date_to + 1)::timestamp at time zone 'Africa/Accra';
  out json;  -- json, not jsonb, keeps the column order
  q text;
begin
  if not private.has_permission('reports.view') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  q := case report
  when 'inventory' then $q$
    select status, publication_status as website, currency, count(*) as vehicles,
      coalesce(sum(price), 0) as listed_value
    from public.vehicles group by 1, 2, 3 order by 1, 2, 3 $q$
  when 'sales' then $q$
    select to_char(s.sold_at, 'YYYY-MM-DD') as date, v.reference, br.name || ' ' || m.name as vehicle,
      c.full_name as customer, u.full_name as salesperson, s.currency, s.selling_price as price,
      coalesce((select sum(amount) from public.sale_payments p where p.sale_id = s.id and p.voided_at is null), 0) as collected,
      s.payment_status as status
    from public.sales s join public.vehicles v on v.id = s.vehicle_id
      join public.vehicle_models m on m.id = v.model_id join public.vehicle_brands br on br.id = m.brand_id
      join public.customers c on c.id = s.customer_id join public.profiles u on u.id = s.salesperson_id
    where s.sold_at >= $1 and s.sold_at < $2 order by s.sold_at $q$
  when 'revenue' then $q$
    with sold as (
      select to_char(s.sold_at, 'YYYY-MM') as month, s.currency, s.selling_price as value,
        case when v.currency = s.currency then s.selling_price - x.acquisition_cost end as profit
      from public.sales s join public.vehicles v on v.id = s.vehicle_id
        left join public.vehicle_private x on x.vehicle_id = v.id
      where s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2),
    got as (
      select to_char(p.paid_at, 'YYYY-MM') as month, s.currency, p.amount
      from public.sale_payments p join public.sales s on s.id = p.sale_id
      where p.voided_at is null and s.payment_status <> 'refunded' and p.paid_at >= $1 and p.paid_at < $2),
    keys as (select month, currency from sold union select month, currency from got)
    select k.month, k.currency,
      (select count(*) from sold s where (s.month, s.currency) = (k.month, k.currency)) as sales,
      coalesce((select sum(value) from sold s where (s.month, s.currency) = (k.month, k.currency)), 0) as sales_value,
      coalesce((select sum(amount) from got g where (g.month, g.currency) = (k.month, k.currency)), 0) as payments_collected,
      (select sum(profit) from sold s where (s.month, s.currency) = (k.month, k.currency)) as profit_estimate,
      (select count(*) from sold s where (s.month, s.currency) = (k.month, k.currency) and profit is null) as sales_without_cost
    from keys k order by 1, 2 $q$
  when 'enquiries' then $q$
    select to_char(created_at, 'YYYY-MM') as month, enquiry_type as type, status, count(*) as enquiries
    from public.enquiries where created_at >= $1 and created_at < $2 group by 1, 2, 3 order by 1, 2, 3 $q$
  when 'appointments' then $q$
    select to_char(starts_at, 'YYYY-MM') as month, kind, status, count(*) as appointments
    from public.appointments where starts_at >= $1 and starts_at < $2 group by 1, 2, 3 order by 1, 2, 3 $q$
  when 'brands' then private.performance_sql('br.name')
  when 'models' then private.performance_sql($n$br.name || ' ' || m.name$n$)
  when 'salespeople' then $q$
    select u.full_name as salesperson,
      (select count(*) from public.enquiries e where e.assigned_to = u.id and e.created_at >= $1 and e.created_at < $2) as enquiries_assigned,
      (select count(*) from public.enquiries e where e.assigned_to = u.id and e.status = 'converted' and e.created_at >= $1 and e.created_at < $2) as converted,
      (select count(*) from public.sales s where s.salesperson_id = u.id and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2) as sales,
      coalesce((select sum(selling_price) from public.sales s where s.salesperson_id = u.id and s.currency = 'GHS' and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2), 0) as value_ghs,
      coalesce((select sum(selling_price) from public.sales s where s.salesperson_id = u.id and s.currency = 'USD' and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2), 0) as value_usd
    from public.profiles u order by sales desc, 1 $q$
  when 'conversion' then $q$
    select enquiry_type as type, count(*) as enquiries,
      count(*) filter (where status = 'converted') as converted,
      round(100.0 * count(*) filter (where status = 'converted') / count(*), 1) as conversion_percent
    from public.enquiries where created_at >= $1 and created_at < $2 group by 1 order by 1 $q$
  when 'most_viewed' then $q$
    select v.reference, br.name || ' ' || m.name as vehicle, sum(w.views) as views
    from public.vehicle_views w join public.vehicles v on v.id = w.vehicle_id
      join public.vehicle_models m on m.id = v.model_id join public.vehicle_brands br on br.id = m.brand_id
    where w.day >= $1::date and w.day < $2::date group by 1, 2 order by 3 desc limit 10 $q$
  when 'most_enquired' then $q$
    select v.reference, br.name || ' ' || m.name as vehicle, count(*) as enquiries
    from public.enquiries e join public.vehicles v on v.id = e.vehicle_id
      join public.vehicle_models m on m.id = v.model_id join public.vehicle_brands br on br.id = m.brand_id
    where e.created_at >= $1 and e.created_at < $2 group by 1, 2 order by 3 desc limit 10 $q$
  when 'stock_brands' then $q$
    select br.name, count(*) as vehicles from public.vehicles v
      join public.vehicle_models m on m.id = v.model_id join public.vehicle_brands br on br.id = m.brand_id
    where v.status not in ('sold', 'archived') group by 1 order by 2 desc, 1 limit 10 $q$
  when 'stock_categories' then $q$
    select coalesce(t.name, 'Not set') as name, count(*) as vehicles from public.vehicles v
      left join public.vehicle_categories t on t.id = v.category_id
    where v.status not in ('sold', 'archived') group by 1 order by 2 desc, 1 $q$
  end;
  if q is null then raise exception 'Unknown report'; end if;
  execute 'select coalesce(json_agg(r), ''[]''::json) from (' || q || ') r' into out using a, b;
  return out;
end;
$$;

create function private.performance_sql(label text) returns text
language sql immutable set search_path = '' as $f$
  select format($q$
    select %s as name,
      (select count(*) from public.enquiries e join public.vehicles v2 on v2.id = e.vehicle_id
        where v2.model_id = any(array_agg(m.id)) and e.created_at >= $1 and e.created_at < $2) as enquiries,
      (select count(*) from public.sales s join public.vehicles v2 on v2.id = s.vehicle_id
        where v2.model_id = any(array_agg(m.id)) and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2) as sales,
      (select coalesce(sum(s.selling_price), 0) from public.sales s join public.vehicles v2 on v2.id = s.vehicle_id
        where v2.model_id = any(array_agg(m.id)) and s.currency = 'GHS' and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2) as value_ghs,
      (select coalesce(sum(s.selling_price), 0) from public.sales s join public.vehicles v2 on v2.id = s.vehicle_id
        where v2.model_id = any(array_agg(m.id)) and s.currency = 'USD' and s.payment_status <> 'refunded' and s.sold_at >= $1 and s.sold_at < $2) as value_usd
    from public.vehicle_models m join public.vehicle_brands br on br.id = m.brand_id
    where exists (select 1 from public.vehicles v where v.model_id = m.id)
    group by 1 order by sales desc, enquiries desc, 1 $q$, label);
$f$;
revoke execute on function public.run_report(text, date, date) from public, anon;
grant execute on function public.run_report(text, date, date) to authenticated;
revoke execute on function private.notify(text, uuid, text, text, text), private.notify_change(),
  private.performance_sql(text) from public;

commit;
