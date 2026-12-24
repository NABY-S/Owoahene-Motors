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
