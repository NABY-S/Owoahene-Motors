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
