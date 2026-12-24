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
