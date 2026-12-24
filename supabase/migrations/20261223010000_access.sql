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
