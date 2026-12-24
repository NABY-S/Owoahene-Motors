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
