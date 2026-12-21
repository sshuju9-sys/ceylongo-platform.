-- Hybrid automatic fare quotes with server-verified route distance and immutable booking snapshots.

create table if not exists public.vehicle_category_fares (
  vehicle_category_id uuid primary key references public.vehicle_categories (id) on delete cascade,
  base_fare numeric(12, 2) not null default 0 check (base_fare between 0 and 9999999999.99),
  price_per_km numeric(12, 2) not null default 0 check (price_per_km between 0 and 9999999999.99),
  minimum_fare numeric(12, 2) not null default 0 check (minimum_fare between 0 and 9999999999.99),
  additional_charges numeric(12, 2) not null default 0 check (additional_charges between 0 and 9999999999.99),
  is_enabled boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_category_fares_total_max_check check (
    greatest(minimum_fare, base_fare + (price_per_km * 1000) + additional_charges)
      <= 9999999999.99
  )
);

drop trigger if exists vehicle_category_fares_set_updated_at on public.vehicle_category_fares;
create trigger vehicle_category_fares_set_updated_at before update on public.vehicle_category_fares
  for each row execute function public.set_updated_at();

alter table public.vehicle_category_fares enable row level security;
drop policy if exists vehicle_category_fares_read_enabled on public.vehicle_category_fares;
create policy vehicle_category_fares_read_enabled on public.vehicle_category_fares
  for select to anon, authenticated using (is_enabled or public.is_admin());
drop policy if exists vehicle_category_fares_admin_write on public.vehicle_category_fares;
create policy vehicle_category_fares_admin_write on public.vehicle_category_fares
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.vehicle_category_fares from public, anon, authenticated, service_role;
grant select on public.vehicle_category_fares to anon, authenticated;
grant insert, update, delete on public.vehicle_category_fares to authenticated;

alter table public.bookings
  add column if not exists distance_meters integer
    check (distance_meters is null or distance_meters between 1 and 1000000),
  add column if not exists fare_breakdown jsonb
    check (fare_breakdown is null or jsonb_typeof(fare_breakdown) = 'object'),
  add column if not exists fare_currency text not null default 'LKR'
    check (fare_currency = 'LKR'),
  add column if not exists fare_quote_status text not null default 'manual_quote_required';

alter table public.bookings drop constraint if exists bookings_fare_quote_status_check;
alter table public.bookings
  add constraint bookings_fare_quote_status_check
  check (fare_quote_status in ('automatically_calculated', 'manual_quote_required', 'manual_quote_provided'));

create or replace function public.bookings_fare_snapshot_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  service_writer boolean := auth.role() = 'service_role';
  admin_writer boolean := public.is_admin();
  manual_quote_booking_id text := current_setting('cg.manual_quote_booking_id', true);
begin
  if tg_op = 'INSERT' then
    if new.estimated_fare is not null
      or new.distance_meters is not null
      or new.fare_breakdown is not null
      or new.fare_currency is distinct from 'LKR'
      or new.fare_quote_status is distinct from 'manual_quote_required' then
      raise exception 'CG: Fare snapshots must be created by the protected booking or quotation workflow.';
    end if;
    return new;
  end if;

  if new.estimated_fare is not distinct from old.estimated_fare
    and new.distance_meters is not distinct from old.distance_meters
    and new.fare_breakdown is not distinct from old.fare_breakdown
    and new.fare_currency is not distinct from old.fare_currency
    and new.fare_quote_status is not distinct from old.fare_quote_status then
    return new;
  end if;

  if service_writer
    and old.created_at = transaction_timestamp()
    and old.estimated_fare is null
    and old.distance_meters is null
    and old.fare_breakdown is null
    and old.fare_currency = 'LKR'
    and old.fare_quote_status = 'manual_quote_required' then
    if new.fare_currency is distinct from 'LKR' then
      raise exception 'CG: Fare snapshots must use LKR.';
    end if;

    if new.fare_quote_status = 'automatically_calculated' then
      if new.distance_meters is null
        or new.estimated_fare is null
        or new.fare_breakdown is null
        or new.fare_breakdown ->> 'status' is distinct from 'automatically_calculated'
        or new.fare_breakdown ->> 'currency' is distinct from 'LKR'
        or jsonb_typeof(new.fare_breakdown -> 'distanceMeters') is distinct from 'number'
        or jsonb_typeof(new.fare_breakdown -> 'finalFare') is distinct from 'number'
        or (new.fare_breakdown ->> 'distanceMeters')::numeric <> new.distance_meters
        or (new.fare_breakdown ->> 'finalFare')::numeric <> new.estimated_fare then
        raise exception 'CG: The automatic fare snapshot is invalid.';
      end if;
    elsif new.fare_quote_status = 'manual_quote_required' then
      if new.estimated_fare is not null
        or new.fare_breakdown is null
        or new.fare_breakdown ->> 'status' is distinct from 'manual_quote_required'
        or new.fare_breakdown ->> 'currency' is distinct from 'LKR'
        or new.fare_breakdown -> 'distanceMeters' is distinct from to_jsonb(new.distance_meters) then
        raise exception 'CG: The manual quotation snapshot is invalid.';
      end if;
    else
      raise exception 'CG: The fare quote status is invalid.';
    end if;
    return new;
  end if;

  if admin_writer
    and manual_quote_booking_id = new.id::text
    and old.fare_quote_status = 'manual_quote_required'
    and new.fare_quote_status = 'manual_quote_provided'
    and new.distance_meters is not distinct from old.distance_meters
    and new.fare_currency = 'LKR' then
    if new.estimated_fare is null
      or new.fare_breakdown is null
      or new.fare_breakdown ->> 'status' is distinct from 'manual_quote_provided'
      or new.fare_breakdown ->> 'currency' is distinct from 'LKR'
      or new.fare_breakdown -> 'distanceMeters' is distinct from to_jsonb(new.distance_meters)
      or jsonb_typeof(new.fare_breakdown -> 'manualFare') is distinct from 'number' then
      raise exception 'CG: The manual fare snapshot is invalid.';
    end if;
    if (new.fare_breakdown ->> 'manualFare')::numeric <> new.estimated_fare then
      raise exception 'CG: Manual fare and snapshot amount must match.';
    end if;
    return new;
  end if;

  raise exception 'CG: Fare snapshots are immutable; use the authorized manual quotation workflow when applicable.';
end;
$$;

drop trigger if exists bookings_fare_snapshot_guard on public.bookings;
create trigger bookings_fare_snapshot_guard
  before insert or update of estimated_fare, distance_meters, fare_breakdown, fare_currency, fare_quote_status
  on public.bookings
  for each row execute function public.bookings_fare_snapshot_guard();

revoke all on function public.bookings_fare_snapshot_guard() from public, anon, authenticated, service_role;

create or replace function public.create_guest_booking_with_fare(
  p_customer_id uuid,
  p_route_distance_meters integer,
  p_booking_type public.booking_type,
  p_pickup_location_id uuid,
  p_destination_location_id uuid,
  p_airport_id uuid,
  p_pickup_at timestamptz,
  p_passengers integer,
  p_vehicle_category_id uuid,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text,
  p_flight_number text,
  p_special_instructions text
)
returns table (
  booking_id uuid,
  reference text,
  status public.booking_status,
  booking_type public.booking_type,
  pickup_location text,
  destination text,
  pickup_at timestamptz,
  passengers integer,
  vehicle_category_name text,
  estimated_fare numeric,
  distance_meters integer,
  fare_breakdown jsonb,
  fare_quote_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_booking record;
  fare public.vehicle_category_fares%rowtype;
  route_charge numeric(12, 2);
  subtotal numeric(12, 2);
  final_fare numeric(12, 2);
  minimum_applied boolean;
  snapshot jsonb;
  quote_status text := 'manual_quote_required';
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'CG: Booking fare validation must be performed by the server.';
  end if;
  if p_route_distance_meters is not null
    and p_route_distance_meters not between 1 and 1000000 then
    raise exception 'CG: Route distance is invalid.';
  end if;

  perform set_config('request.jwt.claim.sub', coalesce(p_customer_id::text, ''), true);

  select * into created_booking
  from public.create_guest_booking(
    p_booking_type,
    p_pickup_location_id,
    p_destination_location_id,
    p_airport_id,
    p_pickup_at,
    p_passengers,
    p_vehicle_category_id,
    p_contact_name,
    p_contact_phone,
    p_contact_email,
    p_flight_number,
    p_special_instructions
  );

  if p_route_distance_meters is not null then
    select * into fare
    from public.vehicle_category_fares
    where vehicle_category_id = p_vehicle_category_id and is_enabled = true;

    if found then
      route_charge := round((p_route_distance_meters::numeric / 1000) * fare.price_per_km, 2);
      subtotal := round(fare.base_fare + route_charge + fare.additional_charges, 2);
      minimum_applied := subtotal < fare.minimum_fare;
      final_fare := round(greatest(subtotal, fare.minimum_fare), 0);
      quote_status := 'automatically_calculated';
      snapshot := jsonb_build_object(
        'status', quote_status,
        'currency', 'LKR',
        'distanceMeters', p_route_distance_meters,
        'distanceKm', round(p_route_distance_meters::numeric / 1000, 3),
        'baseFare', fare.base_fare,
        'pricePerKm', fare.price_per_km,
        'distanceCharge', route_charge,
        'additionalCharges', fare.additional_charges,
        'subtotal', subtotal,
        'minimumFare', fare.minimum_fare,
        'minimumApplied', minimum_applied,
        'finalFare', final_fare
      );
    end if;
  end if;

  if quote_status = 'manual_quote_required' then
    snapshot := jsonb_build_object(
      'status', quote_status,
      'currency', 'LKR',
      'distanceMeters', p_route_distance_meters
    );
  end if;

  update public.bookings
  set estimated_fare = final_fare,
      distance_meters = p_route_distance_meters,
      fare_breakdown = snapshot,
      fare_currency = 'LKR',
      fare_quote_status = quote_status
  where id = created_booking.booking_id;

  return query
  select created_booking.booking_id,
         created_booking.reference,
         created_booking.status,
         created_booking.booking_type,
         created_booking.pickup_location,
         created_booking.destination,
         created_booking.pickup_at,
         created_booking.passengers,
         created_booking.vehicle_category_name,
         final_fare,
         p_route_distance_meters,
         snapshot,
         quote_status;
end;
$$;

create or replace function public.admin_set_manual_booking_quote(
  p_booking_id uuid,
  p_estimated_fare numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_quote_status text;
  current_distance_meters integer;
begin
  if not public.is_admin() then
    raise exception 'CG: Admin access is required.';
  end if;
  if p_estimated_fare is null
    or p_estimated_fare < 0
    or p_estimated_fare > 9999999999.99
    or p_estimated_fare <> round(p_estimated_fare, 2) then
    raise exception 'CG: Enter a valid manual fare in LKR with up to two decimal places.';
  end if;

  select b.fare_quote_status, b.distance_meters
  into current_quote_status, current_distance_meters
  from public.bookings b
  where b.id = p_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;
  if current_quote_status <> 'manual_quote_required' then
    raise exception 'CG: An automatically calculated fare snapshot cannot be replaced.';
  end if;

  perform set_config('cg.manual_quote_booking_id', p_booking_id::text, true);

  update public.bookings b
  set estimated_fare = p_estimated_fare,
      fare_quote_status = 'manual_quote_provided',
      fare_breakdown = jsonb_build_object(
        'status', 'manual_quote_provided',
        'currency', 'LKR',
        'distanceMeters', current_distance_meters,
        'manualFare', p_estimated_fare
      )
  where b.id = p_booking_id;
end;
$$;

revoke all on function public.admin_set_manual_booking_quote(uuid, numeric) from public, anon, authenticated, service_role;
grant execute on function public.admin_set_manual_booking_quote(uuid, numeric) to authenticated;

revoke execute on function public.create_guest_booking(
  public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text
) from public, anon, authenticated, service_role;
grant execute on function public.create_guest_booking(
  public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text
) to service_role;

revoke execute on function public.create_guest_booking_with_fare(
  uuid, integer, public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text
) from public, anon, authenticated, service_role;
grant execute on function public.create_guest_booking_with_fare(
  uuid, integer, public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text
) to service_role;
