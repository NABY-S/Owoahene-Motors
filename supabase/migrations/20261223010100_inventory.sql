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
