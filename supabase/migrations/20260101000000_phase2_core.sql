-- CeylonGo Phase 2: profiles, vehicle categories, bookings, status history,
-- notifications, settings, with Row Level Security.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run once on an empty project.
--
-- Conventions
--  * Error messages that are safe to show users start with 'CG: '.
--  * Customers never UPDATE bookings directly; they call cancel_booking().
--  * Admin actions go through SECURITY DEFINER functions that re-check is_admin().

-- ---------------------------------------------------------------- enums
create type public.user_role as enum ('customer', 'driver', 'admin');
create type public.account_status as enum ('active', 'suspended');
create type public.booking_type as enum
  ('airport_pickup', 'airport_drop', 'city_to_city', 'long_distance', 'local', 'custom');
create type public.booking_status as enum
  ('submitted', 'awaiting_driver', 'driver_assigned', 'driver_confirmed',
   'in_progress', 'completed', 'cancelled', 'rejected');

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  phone text check (phone is null or char_length(phone) <= 20),
  role public.user_role not null default 'customer',
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every new auth user gets a profile. The role is ALWAYS 'customer': it is never
-- read from client-supplied metadata. Promote admins with SQL (see docs).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100),
    nullif(left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 20), '')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

-- ---------------------------------------------------------------- settings
create table public.admin_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);
create trigger admin_settings_set_updated_at before update on public.admin_settings
  for each row execute function public.set_updated_at();

insert into public.admin_settings (key, value, description) values
  ('min_lead_hours', '2'::jsonb, 'Minimum hours between now and the requested pickup time'),
  ('cancellation_cutoff_hours', '12'::jsonb,
   'Customers can cancel assigned bookings until this many hours before pickup. Bookings still in "submitted" can always be cancelled.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- vehicle categories
create table public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  max_passengers integer not null check (max_passengers between 1 and 60),
  luggage_capacity text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger vehicle_categories_set_updated_at before update on public.vehicle_categories
  for each row execute function public.set_updated_at();

-- Category definitions (no prices: pricing arrives with the pricing module).
insert into public.vehicle_categories (slug, name, description, max_passengers, luggage_capacity, sort_order) values
  ('cars', 'Cars', 'Efficient and comfortable for solo travellers and couples.', 3, '2 suitcases', 1),
  ('vans', 'Vans', 'Space for families and groups with plenty of luggage.', 8, '6 suitcases', 2),
  ('suvs', 'SUVs', 'Higher ground clearance for hill roads and longer journeys.', 5, '4 suitcases', 3),
  ('mini-buses', 'Mini buses', 'Weddings, tours and corporate groups travelling together.', 20, 'Group luggage', 4),
  ('luxury', 'Luxury', 'Premium vehicles for executive and special occasions.', 3, '2 suitcases', 5)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- bookings
create sequence public.booking_reference_seq start 1000;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    default ('CG-' || lpad(nextval('public.booking_reference_seq')::text, 6, '0')),
  customer_id uuid not null references public.profiles (id) on delete restrict,
  booking_type public.booking_type not null,
  pickup_location text not null check (char_length(pickup_location) between 2 and 200),
  destination text not null check (char_length(destination) between 2 and 200),
  pickup_at timestamptz not null,
  passengers integer not null check (passengers between 1 and 40),
  vehicle_category_id uuid not null references public.vehicle_categories (id),
  contact_name text not null check (char_length(contact_name) between 2 and 100),
  contact_phone text not null check (char_length(contact_phone) between 7 and 20),
  contact_email text not null check (char_length(contact_email) between 3 and 254),
  flight_number text check (flight_number is null or char_length(flight_number) <= 20),
  special_instructions text check (special_instructions is null or char_length(special_instructions) <= 1000),
  status public.booking_status not null default 'submitted',
  estimated_fare numeric(12, 2) check (estimated_fare is null or estimated_fare >= 0),
  cancelled_reason text check (cancelled_reason is null or char_length(cancelled_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_customer_pickup_idx on public.bookings (customer_id, pickup_at desc);
create index bookings_status_idx on public.bookings (status);
create index bookings_pickup_at_idx on public.bookings (pickup_at);
create index bookings_vehicle_category_idx on public.bookings (vehicle_category_id);

create table public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index booking_status_history_booking_idx on public.booking_status_history (booking_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  title text not null,
  body text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Validate new bookings on the server side of the database (authoritative).
create or replace function public.bookings_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lead_hours numeric;
  cat record;
begin
  select (value #>> '{}')::numeric into lead_hours
    from public.admin_settings where key = 'min_lead_hours';



  
  lead_hours := coalesce(lead_hours, 2);

  if new.pickup_at < now() + (lead_hours::float8 * interval '1 hour') then
    raise exception 'CG: Pickup time must be at least % hours from now.', lead_hours;
  end if;

  select max_passengers, is_active into cat
    from public.vehicle_categories where id = new.vehicle_category_id;
  if not found or not cat.is_active then
    raise exception 'CG: The selected vehicle category is not available.';
  end if;
  if new.passengers > cat.max_passengers then
    raise exception 'CG: The selected vehicle holds at most % passengers.', cat.max_passengers;
  end if;

  -- Customers cannot choose these.
  new.status := 'submitted';
  new.cancelled_reason := null;
  if not public.is_admin() then
    new.estimated_fare := null;
  end if;
  return new;
end $$;

create trigger bookings_before_insert before insert on public.bookings
  for each row execute function public.bookings_before_insert();

-- Valid status transitions only; immutable identity columns.
create or replace function public.bookings_guard_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not (
      (old.status = 'submitted'        and new.status in ('awaiting_driver', 'cancelled', 'rejected')) or
      (old.status = 'awaiting_driver'  and new.status in ('driver_assigned', 'cancelled', 'rejected')) or
      (old.status = 'driver_assigned'  and new.status in ('driver_confirmed', 'awaiting_driver', 'cancelled')) or
      (old.status = 'driver_confirmed' and new.status in ('in_progress', 'cancelled')) or
      (old.status = 'in_progress'      and new.status = 'completed')
    ) then
      raise exception 'CG: Invalid status change from % to %.', old.status, new.status;
    end if;
  end if;
  new.id := old.id;
  new.reference := old.reference;
  new.customer_id := old.customer_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

create trigger bookings_guard_update before update on public.bookings
  for each row execute function public.bookings_guard_update();

-- History + in-app notifications. Note text comes from the transaction-local
-- setting 'cg.note', set by cancel_booking() / admin_set_booking_status().
create or replace function public.bookings_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  note_text text := nullif(current_setting('cg.note', true), '');
  status_label text;
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, auth.uid());

    insert into public.notifications (user_id, booking_id, title, body)
    values (new.customer_id, new.id, 'Booking submitted',
            'Your booking ' || new.reference || ' was received and is awaiting review.');

    insert into public.notifications (user_id, booking_id, title, body)
    select p.id, new.id, 'New booking ' || new.reference,
           new.pickup_location || ' to ' || new.destination
    from public.profiles p where p.role = 'admin' and p.status = 'active';

  elsif new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), note_text);

    status_label := case new.status
      when 'awaiting_driver' then 'approved and is awaiting driver assignment'
      when 'driver_assigned' then 'assigned to a driver'
      when 'driver_confirmed' then 'confirmed by your driver'
      when 'in_progress' then 'started'
      when 'completed' then 'completed'
      when 'cancelled' then 'cancelled'
      when 'rejected' then 'rejected'
      else new.status::text
    end;
    insert into public.notifications (user_id, booking_id, title, body)
    values (new.customer_id, new.id, 'Booking update',
            'Booking ' || new.reference || ' was ' || status_label || '.');
  end if;
  return null;
end $$;

create trigger bookings_after_change after insert or update on public.bookings
  for each row execute function public.bookings_after_change();

-- ---------------------------------------------------------------- RPC functions
-- Customer cancellation. 'submitted' bookings can always be cancelled; later stages
-- follow the cancellation_cutoff_hours rule.
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b record;
  cutoff numeric;
  reason_text text := nullif(left(coalesce(p_reason, ''), 500), '');
begin
  if auth.uid() is null then
    raise exception 'CG: Please sign in.';
  end if;

  select * into b from public.bookings where id = p_booking_id for update;
  if not found or b.customer_id <> auth.uid() then
    raise exception 'CG: Booking not found.';
  end if;

  if b.status not in ('submitted', 'awaiting_driver', 'driver_assigned', 'driver_confirmed') then
    raise exception 'CG: This booking can no longer be cancelled.';
  end if;

  if b.status <> 'submitted' then
    select (value #>> '{}')::numeric into cutoff
      from public.admin_settings where key = 'cancellation_cutoff_hours';
    cutoff := coalesce(cutoff, 12);
    if b.pickup_at < now() + (cutoff::float8 * interval '1 hour') then
      raise exception 'CG: Bookings can only be cancelled online up to % hours before pickup. Please contact us.', cutoff;
    end if;
  end if;

  perform set_config('cg.note', coalesce(reason_text, 'Cancelled by customer'), true);
  update public.bookings
    set status = 'cancelled', cancelled_reason = reason_text
    where id = p_booking_id;
end $$;

-- Admin status change. Phase 2 only allows approve / reject / cancel; driver-related
-- statuses become available when driver assignment is built (Phase 3).
create or replace function public.admin_set_booking_status(
  p_booking_id uuid, p_status public.booking_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  note_text text := nullif(left(coalesce(p_note, ''), 500), '');
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;
  if p_status not in ('awaiting_driver', 'cancelled', 'rejected') then
    raise exception 'CG: This status can only be set once driver assignment is available.';
  end if;

  perform set_config('cg.note', coalesce(note_text, ''), true);
  update public.bookings
    set status = p_status,
        cancelled_reason = case when p_status in ('cancelled', 'rejected') then note_text else cancelled_reason end
    where id = p_booking_id;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;
end $$;

create or replace function public.admin_set_user_status(p_user_id uuid, p_status public.account_status)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;
  update public.profiles set status = p_status
    where id = p_user_id and role = 'customer';
  if not found then
    raise exception 'CG: Customer not found.';
  end if;
end $$;

create or replace function public.admin_customer_summary()
returns table (
  id uuid, full_name text, phone text, email text,
  status public.account_status, created_at timestamptz, booking_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;
  return query
    select p.id, p.full_name, p.phone, u.email::text, p.status, p.created_at,
           (select count(*) from public.bookings b where b.customer_id = p.id)
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'customer'
    order by p.created_at desc
    limit 500;
end $$;

-- ---------------------------------------------------------------- Row Level Security
alter table public.profiles enable row level security;
alter table public.admin_settings enable row level security;
alter table public.vehicle_categories enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.notifications enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- admin_settings
create policy settings_select on public.admin_settings for select to authenticated using (true);
create policy settings_admin_write on public.admin_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- vehicle_categories
create policy categories_select on public.vehicle_categories for select to anon, authenticated
  using (is_active or public.is_admin());
create policy categories_admin_write on public.vehicle_categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- bookings: read own (or all for admins); insert own while account is active.
-- No UPDATE/DELETE policy: changes happen only via the functions above.
create policy bookings_select on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or public.is_admin());
create policy bookings_insert_own on public.bookings for insert to authenticated
  with check (
    customer_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active')
  );

-- booking_status_history: read-only for owners and admins (written by trigger)
create policy history_select on public.booking_status_history for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.customer_id = (select auth.uid())
    )
  );

-- notifications
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- privileges
-- Start from nothing, then grant exactly what the app needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on public.vehicle_categories to anon, authenticated;
grant select on public.profiles, public.admin_settings, public.bookings,
                public.booking_status_history, public.notifications to authenticated;

-- Column-level writes: users cannot touch role or status.
grant update (full_name, phone) on public.profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant insert (customer_id, booking_type, pickup_location, destination, pickup_at, passengers,
              vehicle_category_id, contact_name, contact_phone, contact_email,
              flight_number, special_instructions)
  on public.bookings to authenticated;
grant usage on sequence public.booking_reference_seq to authenticated;
-- Admin writes to settings / categories are gated by RLS policies above.
grant insert, update, delete on public.admin_settings, public.vehicle_categories to authenticated;

-- anon needs EXECUTE too: the vehicle_categories policy calls is_admin() and
-- Postgres checks function privileges even when the expression short-circuits.
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
grant execute on function public.admin_set_booking_status(uuid, public.booking_status, text) to authenticated;
grant execute on function public.admin_set_user_status(uuid, public.account_status) to authenticated;
grant execute on function public.admin_customer_summary() to authenticated;
