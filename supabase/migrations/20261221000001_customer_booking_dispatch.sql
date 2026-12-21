-- Customer fare confirmation and sequential driver dispatch.
-- Adds orchestration around the existing booking, fare, offer and availability RPCs.

insert into public.admin_settings (key, value, description)
values
  ('driver_offer_expiry_seconds', '120'::jsonb, 'Seconds a driver has to respond to a booking offer (15 to 3600).')
on conflict (key) do nothing;

revoke insert on public.bookings from anon, authenticated;
revoke insert (
  customer_id,
  booking_type,
  pickup_location,
  destination,
  pickup_at,
  passengers,
  vehicle_category_id,
  contact_name,
  contact_phone,
  contact_email,
  flight_number,
  special_instructions
) on public.bookings from authenticated;

create or replace function public.dispatch_next_driver_offer(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_candidate record;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_offer_id uuid;
  v_conflict_ref text;
  v_offer_seconds integer;
  v_expires_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || p_booking_id::text, 0));

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found or v_booking.status not in ('pending_assignment', 'awaiting_driver') then
    return null;
  end if;

  perform public.lock_active_driver_booking_offers(p_booking_id);
  if exists (
    select 1
    from public.driver_booking_offers o
    where o.booking_id = p_booking_id
      and o.status in ('offered', 'accepted')
  ) then
    return null;
  end if;

  select (s.value #>> '{}')::integer into v_offer_seconds
  from public.admin_settings s
  where s.key = 'driver_offer_expiry_seconds';
  v_offer_seconds := coalesce(v_offer_seconds, 120);
  if v_offer_seconds < 15 or v_offer_seconds > 3600 then
    raise exception 'CG: Driver offer expiry must be between 15 and 3600 seconds.';
  end if;
  v_expires_at := now() + make_interval(secs => v_offer_seconds);

  for v_candidate in
    select d.id as driver_id, v.id as vehicle_id
    from public.drivers d
    join public.profiles p
      on p.id = d.user_id
     and p.role = 'driver'
     and p.status = 'active'
    join public.vehicles v
      on v.vehicle_category_id = v_booking.vehicle_category_id
     and v.seat_capacity >= v_booking.passengers
     and v.is_active
     and v.is_verified
     and (v.assigned_driver_id is null or v.assigned_driver_id = d.id)
    join public.driver_availability a
      on a.driver_id = d.id
     and a.is_online
     and a.current_vehicle_id = v.id
     and (a.available_from is null or a.available_from <= now())
     and (a.available_until is null or a.available_until >= now())
    where d.is_active
      and d.is_verified
      and not exists (
        select 1
        from public.driver_booking_offers prior
        where prior.booking_id = p_booking_id
          and prior.driver_id = d.id
      )
    order by d.created_at, d.id, v.created_at, v.id
  loop
    perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || v_candidate.driver_id::text, 0));
    perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || v_candidate.vehicle_id::text, 0));

    select * into v_driver
    from public.drivers d
    where d.id = v_candidate.driver_id
    for update;
    if not found
      or not v_driver.is_active
      or not v_driver.is_verified
      or v_driver.user_id is null
      or not exists (
        select 1
        from public.profiles p
        where p.id = v_driver.user_id
          and p.role = 'driver'
          and p.status = 'active'
      ) then
      continue;
    end if;

    select * into v_vehicle
    from public.vehicles v
    where v.id = v_candidate.vehicle_id
    for update;
    if not found
      or not v_vehicle.is_active
      or not v_vehicle.is_verified
      or v_vehicle.vehicle_category_id <> v_booking.vehicle_category_id
      or v_vehicle.seat_capacity < v_booking.passengers
      or (v_vehicle.assigned_driver_id is not null and v_vehicle.assigned_driver_id <> v_driver.id) then
      continue;
    end if;

    if not exists (
      select 1
      from public.driver_availability a
      where a.driver_id = v_driver.id
        and a.is_online
        and a.current_vehicle_id = v_vehicle.id
        and (a.available_from is null or a.available_from <= now())
        and (a.available_until is null or a.available_until >= now())
    ) then
      continue;
    end if;

    select b.reference into v_conflict_ref
    from public.bookings b
    where b.id <> v_booking.id
      and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
      and (b.assigned_driver_id = v_driver.id or b.assigned_vehicle_id = v_vehicle.id)
      and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
    limit 1;

    if v_conflict_ref is null then
      select ob.reference into v_conflict_ref
      from public.driver_booking_offers o
      join public.bookings ob on ob.id = o.booking_id
      where o.booking_id <> v_booking.id
        and o.status in ('offered', 'accepted')
        and (o.driver_id = v_driver.id or o.vehicle_id = v_vehicle.id)
        and abs(extract(epoch from (ob.pickup_at - v_booking.pickup_at))) < 10800
      limit 1;
    end if;

    if v_conflict_ref is not null then
      v_conflict_ref := null;
      continue;
    end if;

    insert into public.driver_booking_offers (
      booking_id,
      driver_id,
      vehicle_id,
      status,
      offered_at,
      expires_at,
      offered_by,
      note
    )
    values (
      p_booking_id,
      v_driver.id,
      v_vehicle.id,
      'offered',
      now(),
      v_expires_at,
      null,
      'Automatic sequential dispatch'
    )
    returning id into v_offer_id;

    perform set_config(
      'cg.note',
      'Offer sent to ' || v_driver.full_name || ' (' || v_vehicle.registration_number || ')',
      true
    );
    update public.bookings
    set assigned_driver_id = v_driver.id,
        assigned_vehicle_id = v_vehicle.id,
        status = 'driver_assigned',
        confirmed_at = null
    where id = p_booking_id;

    insert into public.notifications (user_id, booking_id, title, body)
    values (
      v_driver.user_id,
      p_booking_id,
      'New trip request',
      'Trip ' || v_booking.reference || ' was offered to you. Respond before the offer expires.'
    );

    insert into public.notifications (user_id, booking_id, title, body)
    select p.id, p_booking_id, 'Driver offer sent',
           'Trip ' || v_booking.reference || ' was offered to ' || v_driver.full_name || '.'
    from public.profiles p
    where p.role = 'admin' and p.status = 'active';

    return v_offer_id;
  end loop;

  if v_booking.status <> 'pending_assignment' then
    perform set_config('cg.note', 'No eligible driver is currently available', true);
    update public.bookings
    set status = 'pending_assignment',
        assigned_driver_id = null,
        assigned_vehicle_id = null,
        confirmed_at = null
    where id = p_booking_id;
  end if;

  insert into public.notifications (user_id, booking_id, title, body)
  select p.id, p_booking_id, 'No driver available',
         'Booking ' || v_booking.reference || ' has no eligible available driver. Please review and assign an eligible driver.'
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';

  return null;
end;
$$;

revoke all on function public.dispatch_next_driver_offer(uuid) from public, anon, authenticated, service_role;

create or replace function public.bookings_auto_driver_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending_assignment' then
    perform public.dispatch_next_driver_offer(new.id);
  elsif tg_op = 'UPDATE'
    and new.status = 'awaiting_driver'
    and new.status is distinct from old.status then
    perform public.dispatch_next_driver_offer(new.id);
  end if;
  return null;
end;
$$;

revoke all on function public.bookings_auto_driver_dispatch() from public, anon, authenticated, service_role;

drop trigger if exists bookings_auto_driver_dispatch on public.bookings;
create trigger bookings_auto_driver_dispatch
  after insert or update of status on public.bookings
  for each row execute function public.bookings_auto_driver_dispatch();

create or replace function public.bookings_confirmed_offer_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'driver_confirmed'
    and (
      new.status is distinct from old.status
      or new.assigned_driver_id is distinct from old.assigned_driver_id
      or new.assigned_vehicle_id is distinct from old.assigned_vehicle_id
    )
    and not exists (
      select 1
      from public.driver_booking_offers o
      where o.booking_id = new.id
        and o.driver_id = new.assigned_driver_id
        and o.vehicle_id = new.assigned_vehicle_id
        and o.status = 'accepted'
    ) then
    raise exception 'CG: A booking can only be confirmed after its assigned driver accepts the offer.';
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_confirmed_offer_guard() from public, anon, authenticated, service_role;

drop trigger if exists bookings_confirmed_offer_guard on public.bookings;
create trigger bookings_confirmed_offer_guard
  before update of status on public.bookings
  for each row execute function public.bookings_confirmed_offer_guard();

revoke all on function public.admin_assign_booking(uuid, uuid, uuid, boolean, text)
  from public, anon, authenticated;

drop policy if exists driver_availability_admin_select on public.driver_availability;
create policy driver_availability_admin_select
  on public.driver_availability
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists bookings_driver_select on public.bookings;
create policy bookings_driver_select
  on public.bookings
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and (
      assigned_driver_id in (
        select d.id
        from public.drivers d
        where d.user_id = auth.uid()
      )
      or exists (
        select 1
        from public.driver_booking_offers o
        join public.drivers d on d.id = o.driver_id
        where o.booking_id = bookings.id
          and d.user_id = auth.uid()
          and o.status in ('offered', 'accepted')
      )
    )
  );

drop policy if exists vehicles_driver_select on public.vehicles;
create policy vehicles_driver_select
  on public.vehicles
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and (
      assigned_driver_id in (
        select d.id
        from public.drivers d
        where d.user_id = auth.uid()
      )
      or (
        assigned_driver_id is null
        and is_active
        and is_verified
      )
      or exists (
        select 1
        from public.driver_availability a
        join public.drivers d on d.id = a.driver_id
        where d.user_id = auth.uid()
          and a.current_vehicle_id = vehicles.id
      )
    )
  );

create or replace function public.expire_driver_booking_offers()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer_id uuid;
  v_booking_id uuid;
  v_booking public.bookings%rowtype;
  v_offer public.driver_booking_offers%rowtype;
  v_expired_count integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('cg:driver-offer-expiry-worker', 0));

  for v_offer_id in
    select o.id
    from public.driver_booking_offers o
    where o.status = 'offered'
      and o.expires_at <= now()
    order by o.expires_at, o.id
    limit 100
  loop
    select o.booking_id into v_booking_id
    from public.driver_booking_offers o
    where o.id = v_offer_id;
    if not found then
      continue;
    end if;

    perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || v_booking_id::text, 0));
    select * into v_booking
    from public.bookings b
    where b.id = v_booking_id
    for update;
    if not found then
      continue;
    end if;

    perform pg_advisory_xact_lock(hashtextextended('cg:offer:' || v_offer_id::text, 0));
    select * into v_offer
    from public.driver_booking_offers o
    where o.id = v_offer_id
    for update;
    if not found or v_offer.status <> 'offered' or v_offer.expires_at > now() then
      continue;
    end if;

    update public.driver_booking_offers
    set status = 'expired',
        responded_at = now(),
        rejection_reason = null
    where id = v_offer_id;

    if v_booking.status = 'driver_assigned'
      and v_booking.assigned_driver_id is not distinct from v_offer.driver_id
      and v_booking.assigned_vehicle_id is not distinct from v_offer.vehicle_id then
      perform set_config('cg.note', 'Driver offer expired without a response', true);
      update public.bookings
      set status = 'awaiting_driver',
          assigned_driver_id = null,
          assigned_vehicle_id = null,
          confirmed_at = null
      where id = v_booking_id;
      v_expired_count := v_expired_count + 1;
    end if;
  end loop;

  return v_expired_count;
end;
$$;

revoke all on function public.expire_driver_booking_offers() from public, anon, authenticated, service_role;

create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'ceylongo-expire-driver-offers'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'ceylongo-expire-driver-offers',
    '* * * * *',
    'select public.expire_driver_booking_offers();'
  );
end;
$$;

create or replace function public.create_guest_booking_with_confirmed_fare(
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
  p_special_instructions text,
  p_confirmed_fare numeric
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
  v_created record;
  v_current_status public.booking_status;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'CG: Booking fare confirmation must be validated by the server.';
  end if;
  if p_confirmed_fare is not null
    and (p_confirmed_fare < 0 or p_confirmed_fare > 9999999999.99
         or p_confirmed_fare <> round(p_confirmed_fare, 2)) then
    raise exception 'CG: The confirmed fare is invalid.';
  end if;

  select * into v_created
  from public.create_guest_booking_with_fare(
    p_customer_id,
    p_route_distance_meters,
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

  if v_created.fare_quote_status = 'automatically_calculated' then
    if p_confirmed_fare is null or p_confirmed_fare is distinct from v_created.estimated_fare then
      raise exception 'CG: The fare changed. Review the current estimate before submitting.';
    end if;
  elsif p_confirmed_fare is not null then
    raise exception 'CG: Automatic pricing is no longer available. Review the manual quotation notice before submitting.';
  end if;

  select b.status into v_current_status
  from public.bookings b
  where b.id = v_created.booking_id;

  return query
  select v_created.booking_id,
         v_created.reference,
         coalesce(v_current_status, v_created.status),
         v_created.booking_type,
         v_created.pickup_location,
         v_created.destination,
         v_created.pickup_at,
         v_created.passengers,
         v_created.vehicle_category_name,
         v_created.estimated_fare,
         v_created.distance_meters,
         v_created.fare_breakdown,
         v_created.fare_quote_status;
end;
$$;

revoke all on function public.create_guest_booking_with_confirmed_fare(
  uuid, integer, public.booking_type, uuid, uuid, uuid, timestamptz, integer,
  uuid, text, text, text, text, text, numeric
) from public, anon, authenticated, service_role;
grant execute on function public.create_guest_booking_with_confirmed_fare(
  uuid, integer, public.booking_type, uuid, uuid, uuid, timestamptz, integer,
  uuid, text, text, text, text, text, numeric
) to service_role;
