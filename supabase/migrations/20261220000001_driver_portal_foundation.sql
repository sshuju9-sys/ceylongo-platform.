-- CeylonGo Driver Portal Foundation
--
-- Additive database foundation for the driver portal.
-- Existing migrations, booking statuses and booking status guards are preserved.
--
-- Intended availability behavior:
--   * Availability is advisory and can only be changed by an active, verified,
--     auth-linked driver.
--   * Dispatch may create an offer only while the driver is online for the
--     selected vehicle and within an optional availability window.
--   * The accept RPC rechecks availability and all verified/active/conflict rules.

-- ---------------------------------------------------------------- 1. Auth-linked fleet records

alter table public.drivers
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create unique index if not exists drivers_user_id_unique_idx
  on public.drivers (user_id)
  where user_id is not null;

create or replace function public.is_authenticated_driver()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.drivers d on d.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'driver'
      and p.status = 'active'
      and d.is_verified = true
      and d.is_active = true
  );
$$;

create or replace function public.admin_link_driver_to_user(
  p_driver_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver record;
begin
  if not public.is_admin() then
    raise exception 'CG: Admin access is required.';
  end if;

  select * into v_driver
  from public.drivers
  where id = p_driver_id
  for update;

  if not found then
    raise exception 'CG: Driver not found.';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'CG: Auth account not found.';
  end if;
  if exists (
    select 1
    from public.drivers
    where user_id = p_user_id and id <> p_driver_id
  ) then
    raise exception 'CG: This auth account is already linked to another driver.';
  end if;

  update public.profiles
  set role = 'driver', status = 'active'
  where id = p_user_id;
  if not found then
    raise exception 'CG: Profile not found for this auth account.';
  end if;

  update public.drivers
  set user_id = p_user_id
  where id = p_driver_id;
end;
$$;

-- ---------------------------------------------------------------- 4. Reconcile existing booking mutations

create or replace function public.cancel_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings%rowtype;
  cutoff numeric;
  reason_text text := nullif(left(coalesce(p_reason, ''), 500), '');
  v_driver record;
begin
  if auth.uid() is null then
    raise exception 'CG: Please sign in.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || p_booking_id::text, 0));

  select * into b
  from public.bookings
  where id = p_booking_id
  for update;

  if not found or b.customer_id is distinct from auth.uid() then
    raise exception 'CG: Booking not found.';
  end if;
  if b.status not in ('submitted', 'pending_assignment', 'awaiting_driver', 'driver_assigned', 'driver_confirmed') then
    raise exception 'CG: This booking can no longer be cancelled.';
  end if;
  if b.status <> 'submitted' and b.status <> 'pending_assignment' then
    select (value #>> '{}')::numeric into cutoff
    from public.admin_settings
    where key = 'cancellation_cutoff_hours';
    cutoff := coalesce(cutoff, 12);
    if b.pickup_at < now() + (cutoff::float8 * interval '1 hour') then
      raise exception 'CG: Bookings can only be cancelled online up to % hours before pickup. Please contact us.', cutoff;
    end if;
  end if;

  perform public.lock_active_driver_booking_offers(p_booking_id);

  if b.assigned_driver_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || b.assigned_driver_id::text, 0));
  end if;
  if b.assigned_vehicle_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || b.assigned_vehicle_id::text, 0));
  end if;

  update public.driver_booking_offers
  set status = 'cancelled',
      responded_at = now(),
      rejection_reason = coalesce(reason_text, 'Cancelled by customer')
  where booking_id = p_booking_id
    and status in ('offered', 'accepted');

  perform set_config('cg.note', coalesce(reason_text, 'Cancelled by customer'), true);
  update public.bookings
  set status = 'cancelled',
      cancelled_reason = reason_text,
      assigned_driver_id = null,
      assigned_vehicle_id = null,
      confirmed_at = null
  where id = p_booking_id;

  select d.* into v_driver
  from public.drivers d
  where d.id = b.assigned_driver_id;

  if v_driver.user_id is not null then
    insert into public.notifications (user_id, booking_id, title, body)
    values (
      v_driver.user_id,
      p_booking_id,
      'Trip cancelled',
      'Trip ' || b.reference || ' was cancelled.'
    );
  end if;
end;
$$;

create or replace function public.admin_assign_booking(
  p_booking_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid,
  p_confirm boolean default true,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_conflict_ref text;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  v_target_status public.booking_status;
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || p_booking_id::text, 0));

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;
  if v_booking.status not in ('pending_assignment', 'submitted', 'awaiting_driver', 'driver_assigned', 'driver_confirmed') then
    raise exception 'CG: This booking status cannot be assigned.';
  end if;

  perform public.lock_active_driver_booking_offers(p_booking_id);
  perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || p_driver_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || p_vehicle_id::text, 0));

  select * into v_driver
  from public.drivers
  where id = p_driver_id
  for update;
  if not found or not v_driver.is_active or not v_driver.is_verified then
    raise exception 'CG: Only verified, active drivers can be assigned.';
  end if;
  if v_driver.user_id is not null
    and not exists (
      select 1
      from public.profiles p
      where p.id = v_driver.user_id
        and p.role = 'driver'
        and p.status = 'active'
    ) then
    raise exception 'CG: The assigned driver account is suspended or not active.';
  end if;

  select * into v_vehicle
  from public.vehicles
  where id = p_vehicle_id
  for update;
  if not found or not v_vehicle.is_active or not v_vehicle.is_verified then
    raise exception 'CG: Only verified, active vehicles can be assigned.';
  end if;
  if v_vehicle.vehicle_category_id <> v_booking.vehicle_category_id then
    raise exception 'CG: Selected vehicle category does not match this booking.';
  end if;
  if v_vehicle.seat_capacity < v_booking.passengers then
    raise exception 'CG: Selected vehicle has % seats, which is fewer than % passengers.',
      v_vehicle.seat_capacity, v_booking.passengers;
  end if;
  if v_vehicle.assigned_driver_id is not null
    and v_vehicle.assigned_driver_id <> v_driver.id then
    raise exception 'CG: The vehicle is assigned to another driver.';
  end if;

  if p_confirm then
    if v_driver.user_id is null
      or not exists (
        select 1
        from public.profiles p
        where p.id = v_driver.user_id
          and p.role = 'driver'
          and p.status = 'active'
      ) then
      raise exception 'CG: Confirmation requires an active linked driver account.';
    end if;
    if not exists (
      select 1
      from public.driver_availability a
      where a.driver_id = v_driver.id
        and a.is_online = true
        and a.current_vehicle_id = v_vehicle.id
        and (a.available_from is null or a.available_from <= now())
        and (a.available_until is null or a.available_until >= now())
    ) then
      raise exception 'CG: Confirmation requires the assigned driver to be available for this vehicle.';
    end if;
  end if;

  select b.reference into v_conflict_ref
  from public.bookings b
  where b.id <> v_booking.id
    and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
    and (b.assigned_vehicle_id = p_vehicle_id or b.assigned_driver_id = p_driver_id)
    and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
  limit 1;

  if v_conflict_ref is null then
    select ob.reference into v_conflict_ref
    from public.driver_booking_offers o
    join public.bookings ob on ob.id = o.booking_id
    where o.booking_id <> v_booking.id
      and o.status in ('offered', 'accepted')
      and (o.vehicle_id = p_vehicle_id or o.driver_id = p_driver_id)
      and abs(extract(epoch from (ob.pickup_at - v_booking.pickup_at))) < 10800
    limit 1;
  end if;

  if v_conflict_ref is not null then
    raise exception 'CG: Vehicle or driver has a conflicting booking or offer (%) within 3 hours.',
      v_conflict_ref;
  end if;

  update public.driver_booking_offers
  set status = 'cancelled',
      responded_at = now(),
      rejection_reason = coalesce(v_note, 'Superseded by dispatch reassignment')
  where booking_id = p_booking_id
    and status in ('offered', 'accepted');

  v_target_status := case when p_confirm then 'driver_confirmed' else 'driver_assigned' end;

  perform set_config(
    'cg.note',
    coalesce(v_note, 'Assigned ' || v_driver.full_name || ' (' || v_vehicle.registration_number || ')'),
    true
  );

  update public.bookings
  set assigned_driver_id = p_driver_id,
      assigned_vehicle_id = p_vehicle_id,
      status = v_target_status,
      confirmed_at = case
        when p_confirm then coalesce(confirmed_at, now())
        else confirmed_at
      end
  where id = p_booking_id;

  if v_driver.user_id is not null then
    insert into public.notifications (user_id, booking_id, title, body)
    values (
      v_driver.user_id,
      p_booking_id,
      case when p_confirm then 'Trip confirmed' else 'Trip assigned' end,
      'Trip ' || v_booking.reference || ' was ' ||
        case when p_confirm then 'confirmed.' else 'assigned to you.' end
    );
  end if;
end;
$$;

create or replace function public.admin_set_booking_status(
  p_booking_id uuid,
  p_status public.booking_status,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  note_text text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  v_conflict_ref text;
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || p_booking_id::text, 0));

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;

  perform public.lock_active_driver_booking_offers(p_booking_id);

  if v_booking.assigned_driver_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || v_booking.assigned_driver_id::text, 0));
  end if;
  if v_booking.assigned_vehicle_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || v_booking.assigned_vehicle_id::text, 0));
  end if;

  if p_status in ('driver_assigned', 'driver_confirmed') then
    if v_booking.assigned_driver_id is null or v_booking.assigned_vehicle_id is null then
      raise exception 'CG: Assign a verified driver and vehicle before setting this status.';
    end if;
    select * into v_driver
    from public.drivers
    where id = v_booking.assigned_driver_id
    for update;
    select * into v_vehicle
    from public.vehicles
    where id = v_booking.assigned_vehicle_id
    for update;
    if v_driver.id is null
      or v_vehicle.id is null
      or not v_driver.is_verified
      or not v_driver.is_active
      or not v_vehicle.is_verified
      or not v_vehicle.is_active
      or v_vehicle.seat_capacity < v_booking.passengers
      or (v_vehicle.vehicle_category_id is distinct from v_booking.vehicle_category_id) then
      raise exception 'CG: Assignment is not verified and active.';
    end if;

    if v_driver.user_id is null
      or not exists (
        select 1
        from public.profiles p
        where p.id = v_driver.user_id
          and p.role = 'driver'
          and p.status = 'active'
      ) then
      raise exception 'CG: The assigned driver account is not active.';
    end if;

    if not exists (
      select 1
      from public.driver_availability a
      where a.driver_id = v_driver.id
        and a.is_online = true
        and a.current_vehicle_id = v_vehicle.id
        and (a.available_from is null or a.available_from <= now())
        and (a.available_until is null or a.available_until >= now())
    ) then
      raise exception 'CG: The assigned driver is not available for this vehicle.';
    end if;

    select b.reference into v_conflict_ref
    from public.bookings b
    where b.id <> v_booking.id
      and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
      and (b.assigned_vehicle_id = v_vehicle.id or b.assigned_driver_id = v_driver.id)
      and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
    limit 1;

    if v_conflict_ref is null then
      select ob.reference into v_conflict_ref
      from public.driver_booking_offers o
      join public.bookings ob on ob.id = o.booking_id
      where o.booking_id <> v_booking.id
        and o.status in ('offered', 'accepted')
        and (o.vehicle_id = v_vehicle.id or o.driver_id = v_driver.id)
        and abs(extract(epoch from (ob.pickup_at - v_booking.pickup_at))) < 10800
      limit 1;
    end if;

    if v_conflict_ref is not null then
      raise exception 'CG: Vehicle or driver has a conflicting booking or offer (%) within 3 hours.',
        v_conflict_ref;
    end if;
  end if;

  if p_status in ('cancelled', 'rejected', 'awaiting_driver', 'pending_assignment', 'submitted',
                  'driver_assigned', 'driver_confirmed') then
    update public.driver_booking_offers
    set status = 'cancelled',
        responded_at = now(),
        rejection_reason = coalesce(
          note_text,
          case
            when p_status in ('cancelled', 'rejected') then 'Cancelled or rejected by dispatch'
            when p_status in ('pending_assignment', 'awaiting_driver', 'submitted')
              then 'Cancelled or reassigned by dispatch'
            else 'Superseded by dispatch status update'
          end
        )
    where booking_id = p_booking_id
      and status in ('offered', 'accepted');
  end if;

  perform set_config('cg.note', coalesce(note_text, ''), true);
  update public.bookings
  set status = p_status,
      cancelled_reason = case
        when p_status in ('cancelled', 'rejected') then note_text
        else cancelled_reason
      end,
      assigned_driver_id = case
        when p_status in ('cancelled', 'rejected', 'pending_assignment', 'awaiting_driver', 'submitted')
          then null
        else assigned_driver_id
      end,
      assigned_vehicle_id = case
        when p_status in ('cancelled', 'rejected', 'pending_assignment', 'awaiting_driver', 'submitted')
          then null
        else assigned_vehicle_id
      end,
      confirmed_at = case
        when p_status = 'driver_confirmed' then coalesce(confirmed_at, now())
        when p_status in ('cancelled', 'rejected', 'pending_assignment', 'awaiting_driver', 'submitted')
          then null
        else confirmed_at
      end
  where id = p_booking_id;
end;
$$;

create or replace function public.driver_accept_booking_offer(
  p_offer_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.driver_booking_offers%rowtype;
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_conflict_ref text;
  v_booking_id uuid;
begin
  if auth.uid() is null then
    raise exception 'CG: Please sign in.';
  end if;
  if not public.is_authenticated_driver() then
    raise exception 'CG: Active verified driver access is required.';
  end if;

  select o.booking_id into v_booking_id
  from public.driver_booking_offers o
  where o.id = p_offer_id;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || v_booking_id::text, 0));
  select * into v_booking
  from public.bookings
  where id = v_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:offer:' || p_offer_id::text, 0));
  select o.* into v_offer
  from public.driver_booking_offers o
  where o.id = p_offer_id
  for update;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;
  if v_offer.status <> 'offered' then
    raise exception 'CG: This trip offer is no longer available.';
  end if;

  if v_offer.expires_at <= now() then
    update public.driver_booking_offers
    set status = 'expired',
        responded_at = now(),
        rejection_reason = null
    where id = p_offer_id;

    update public.bookings b
    set status = 'awaiting_driver',
        assigned_driver_id = null,
        assigned_vehicle_id = null,
        confirmed_at = null
    where b.id = v_offer.booking_id
      and b.status = 'driver_assigned'
      and b.assigned_driver_id is not distinct from v_offer.driver_id
      and b.assigned_vehicle_id is not distinct from v_offer.vehicle_id;

    insert into public.notifications (user_id, booking_id, title, body)
    select p.id, v_offer.booking_id, 'Trip offer expired',
           'An offered trip expired and is available for reassignment.'
    from public.profiles p
    where p.role = 'admin' and p.status = 'active';

    return 'expired';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || v_offer.driver_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || v_offer.vehicle_id::text, 0));

  select * into v_driver
  from public.drivers
  where id = v_offer.driver_id
  for update;
  if not found
    or v_driver.user_id is distinct from auth.uid()
    or not v_driver.is_verified
    or not v_driver.is_active
    or not exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'driver'
        and p.status = 'active'
    ) then
    raise exception 'CG: This trip offer does not belong to an active verified driver.';
  end if;

  if v_booking.status <> 'driver_assigned'
    or v_booking.assigned_driver_id is distinct from v_offer.driver_id
    or v_booking.assigned_vehicle_id is distinct from v_offer.vehicle_id then
    raise exception 'CG: This offer is no longer linked to the current booking assignment.';
  end if;

  select * into v_vehicle
  from public.vehicles
  where id = v_offer.vehicle_id
  for update;
  if not found or not v_vehicle.is_verified or not v_vehicle.is_active then
    raise exception 'CG: The assigned vehicle is no longer verified and active.';
  end if;
  if v_vehicle.vehicle_category_id <> v_booking.vehicle_category_id
    or v_vehicle.seat_capacity < v_booking.passengers then
    raise exception 'CG: The assigned vehicle no longer satisfies this booking.';
  end if;
  if v_vehicle.assigned_driver_id is not null
    and v_vehicle.assigned_driver_id <> v_driver.id then
    raise exception 'CG: The assigned vehicle is linked to another driver.';
  end if;

  if not exists (
    select 1
    from public.driver_availability a
    where a.driver_id = v_driver.id
      and a.is_online = true
      and a.current_vehicle_id = v_offer.vehicle_id
      and (a.available_from is null or a.available_from <= now())
      and (a.available_until is null or a.available_until >= now())
  ) then
    raise exception 'CG: You must be available for the assigned vehicle before accepting.';
  end if;

  select b.reference into v_conflict_ref
  from public.bookings b
  where b.id <> v_booking.id
    and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
    and (b.assigned_vehicle_id = v_offer.vehicle_id or b.assigned_driver_id = v_offer.driver_id)
    and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
  limit 1;

  if v_conflict_ref is null then
    select ob.reference into v_conflict_ref
    from public.driver_booking_offers o
    join public.bookings ob on ob.id = o.booking_id
    where o.booking_id <> v_booking.id
      and o.status in ('offered', 'accepted')
      and (o.vehicle_id = v_offer.vehicle_id or o.driver_id = v_offer.driver_id)
      and abs(extract(epoch from (ob.pickup_at - v_booking.pickup_at))) < 10800
    limit 1;
  end if;

  if v_conflict_ref is not null then
    raise exception 'CG: Vehicle or driver has a conflicting booking or offer (%) within 3 hours.',
      v_conflict_ref;
  end if;

  perform set_config('cg.note', 'Accepted by assigned driver', true);

  update public.driver_booking_offers
  set status = 'accepted',
      responded_at = now(),
      rejection_reason = null
  where id = p_offer_id;

  update public.bookings
  set status = 'driver_confirmed',
      confirmed_at = coalesce(confirmed_at, now())
  where id = v_offer.booking_id;

  insert into public.notifications (user_id, booking_id, title, body)
  select p.id, v_offer.booking_id, 'Trip accepted',
         'Trip ' || v_booking.reference || ' was accepted by ' || v_driver.full_name || '.'
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';

  return 'accepted';
end;
$$;

create or replace function public.driver_reject_booking_offer(
  p_offer_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.driver_booking_offers%rowtype;
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_reason text := nullif(left(trim(coalesce(p_reason, '')), 500), '');
  v_booking_id uuid;
begin
  if auth.uid() is null then
    raise exception 'CG: Please sign in.';
  end if;
  if not public.is_authenticated_driver() then
    raise exception 'CG: Active verified driver access is required.';
  end if;

  select o.booking_id into v_booking_id
  from public.driver_booking_offers o
  where o.id = p_offer_id;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || v_booking_id::text, 0));
  select * into v_booking
  from public.bookings
  where id = v_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:offer:' || p_offer_id::text, 0));
  select o.* into v_offer
  from public.driver_booking_offers o
  where o.id = p_offer_id
  for update;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;
  if v_offer.status <> 'offered' then
    raise exception 'CG: This trip offer is no longer available.';
  end if;
  if v_offer.expires_at <= now() then
    update public.driver_booking_offers
    set status = 'expired',
        responded_at = now(),
        rejection_reason = null
    where id = p_offer_id;

    update public.bookings b
    set status = 'awaiting_driver',
        assigned_driver_id = null,
        assigned_vehicle_id = null,
        confirmed_at = null
    where b.id = v_offer.booking_id
      and b.status = 'driver_assigned'
      and b.assigned_driver_id is not distinct from v_offer.driver_id
      and b.assigned_vehicle_id is not distinct from v_offer.vehicle_id;

    insert into public.notifications (user_id, booking_id, title, body)
    select p.id, v_offer.booking_id, 'Trip offer expired',
           'An offered trip expired and is available for reassignment.'
    from public.profiles p
    where p.role = 'admin' and p.status = 'active';
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || v_offer.driver_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || v_offer.vehicle_id::text, 0));

  select * into v_driver
  from public.drivers
  where id = v_offer.driver_id
  for update;
  if not found
    or v_driver.user_id is distinct from auth.uid()
    or not v_driver.is_verified
    or not v_driver.is_active
    or not public.is_authenticated_driver() then
    raise exception 'CG: This trip offer does not belong to an active verified driver.';
  end if;

  if v_booking.status <> 'driver_assigned'
    or v_booking.assigned_driver_id is distinct from v_offer.driver_id
    or v_booking.assigned_vehicle_id is distinct from v_offer.vehicle_id then
    raise exception 'CG: This offer is no longer linked to the current booking assignment.';
  end if;

  perform set_config(
    'cg.note',
    coalesce(v_reason, 'Rejected by assigned driver'),
    true
  );

  update public.driver_booking_offers
  set status = 'rejected',
      responded_at = now(),
      rejection_reason = v_reason
  where id = p_offer_id;

  update public.bookings
  set status = 'awaiting_driver',
      assigned_driver_id = null,
      assigned_vehicle_id = null,
      confirmed_at = null
  where id = v_offer.booking_id;

  insert into public.notifications (user_id, booking_id, title, body)
  select p.id, v_offer.booking_id, 'Trip rejected',
         'Trip ' || v_booking.reference || ' was rejected by ' || v_driver.full_name || '.'
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';
end;
$$;

create or replace function public.admin_cancel_driver_offer(
  p_offer_id uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.driver_booking_offers%rowtype;
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  v_booking_id uuid;
begin
  if not public.is_admin() then
    raise exception 'CG: Admin access is required.';
  end if;

  select o.booking_id into v_booking_id
  from public.driver_booking_offers o
  where o.id = p_offer_id;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || v_booking_id::text, 0));
  select * into v_booking
  from public.bookings
  where id = v_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:offer:' || p_offer_id::text, 0));
  select o.* into v_offer
  from public.driver_booking_offers o
  where o.id = p_offer_id
  for update;
  if not found then
    raise exception 'CG: Trip offer not found.';
  end if;
  if v_offer.status not in ('offered', 'accepted') then
    raise exception 'CG: This trip offer cannot be cancelled.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || v_offer.driver_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || v_offer.vehicle_id::text, 0));

  select * into v_driver
  from public.drivers
  where id = v_offer.driver_id
  for update;

  perform set_config(
    'cg.note',
    coalesce(v_note, 'Trip offer cancelled by dispatch'),
    true
  );

  update public.driver_booking_offers
  set status = 'cancelled',
      responded_at = now(),
      rejection_reason = v_note
  where id = p_offer_id;

  if v_offer.status = 'accepted'
    or v_offer.status = 'offered' then
    if v_booking.status in ('driver_assigned', 'driver_confirmed')
      and v_booking.assigned_driver_id is not distinct from v_offer.driver_id
      and v_booking.assigned_vehicle_id is not distinct from v_offer.vehicle_id then
      update public.bookings
      set status = 'awaiting_driver',
          assigned_driver_id = null,
          assigned_vehicle_id = null,
          confirmed_at = null
      where id = v_offer.booking_id;
    end if;
  end if;

  insert into public.notifications (user_id, booking_id, title, body)
  select v_driver.user_id,
         v_offer.booking_id,
         'Trip offer cancelled',
         'Trip ' || v_booking.reference || ' was cancelled by dispatch.'
  where v_driver.user_id is not null;

  insert into public.notifications (user_id, booking_id, title, body)
  select p.id, v_offer.booking_id, 'Trip cancelled',
         'Trip ' || v_booking.reference || ' offer was cancelled.'
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';
end;
$$;

revoke all on function public.is_authenticated_driver() from public, anon, authenticated;
revoke all on function public.admin_link_driver_to_user(uuid, uuid) from public, anon, authenticated;
grant execute on function public.is_authenticated_driver() to authenticated;
grant execute on function public.admin_link_driver_to_user(uuid, uuid) to authenticated;

create or replace function public.lock_active_driver_booking_offers(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer_id uuid;
begin
  for v_offer_id in
    select o.id
    from public.driver_booking_offers o
    where o.booking_id = p_booking_id
      and o.status in ('offered', 'accepted')
    order by o.id
  loop
    perform pg_advisory_xact_lock(hashtextextended('cg:offer:' || v_offer_id::text, 0));
    perform 1
    from public.driver_booking_offers o
    where o.id = v_offer_id
    for update;
  end loop;
end;
$$;

revoke all on function public.lock_active_driver_booking_offers(uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. Availability

create table if not exists public.driver_availability (
  driver_id uuid primary key references public.drivers (id) on delete cascade,
  is_online boolean not null default false,
  available_from timestamptz,
  available_until timestamptz,
  current_vehicle_id uuid references public.vehicles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint driver_availability_window_check
    check (
      available_from is null
      or available_until is null
      or available_until >= available_from
    )
);

create index if not exists driver_availability_online_idx
  on public.driver_availability (is_online, available_until);

drop trigger if exists driver_availability_set_updated_at on public.driver_availability;
create trigger driver_availability_set_updated_at
  before update on public.driver_availability
  for each row execute function public.set_updated_at();

alter table public.driver_availability enable row level security;

drop policy if exists driver_availability_own_select on public.driver_availability;
create policy driver_availability_own_select
  on public.driver_availability
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and exists (
      select 1
      from public.drivers d
      where d.id = driver_availability.driver_id
        and d.user_id = auth.uid()
    )
  );

create or replace function public.driver_set_availability(
  p_is_online boolean,
  p_available_from timestamptz default null,
  p_available_until timestamptz default null,
  p_vehicle_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver record;
  v_vehicle record;
begin
  if auth.uid() is null then
    raise exception 'CG: Please sign in.';
  end if;
  if not public.is_authenticated_driver() then
    raise exception 'CG: Active verified driver access is required.';
  end if;
  if p_available_from is not null
    and p_available_until is not null
    and p_available_until < p_available_from then
    raise exception 'CG: Availability end time cannot be before the start time.';
  end if;

  select * into v_driver
  from public.drivers
  where user_id = auth.uid()
  for update;

  if not found then
    raise exception 'CG: Driver profile not found.';
  end if;

  if p_vehicle_id is not null then
    select * into v_vehicle
    from public.vehicles
    where id = p_vehicle_id
    for update;

    if not found or not v_vehicle.is_active or not v_vehicle.is_verified then
      raise exception 'CG: The selected vehicle must be verified and active.';
    end if;
    if v_vehicle.assigned_driver_id is not null
      and v_vehicle.assigned_driver_id <> v_driver.id then
      raise exception 'CG: This vehicle is assigned to another driver.';
    end if;
  end if;

  insert into public.driver_availability (
    driver_id,
    is_online,
    available_from,
    available_until,
    current_vehicle_id
  )
  values (
    v_driver.id,
    p_is_online,
    p_available_from,
    p_available_until,
    p_vehicle_id
  )
  on conflict (driver_id) do update
  set is_online = excluded.is_online,
      available_from = excluded.available_from,
      available_until = excluded.available_until,
      current_vehicle_id = excluded.current_vehicle_id;
end;
$$;

revoke all on function public.driver_set_availability(boolean, timestamptz, timestamptz, uuid)
  from public, anon, authenticated;
grant execute on function public.driver_set_availability(boolean, timestamptz, timestamptz, uuid)
  to authenticated;

revoke all on public.driver_availability from public, anon, authenticated;
grant select on public.driver_availability to authenticated;

-- ---------------------------------------------------------------- 3. Booking offer lifecycle

create table if not exists public.driver_booking_offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete restrict,
  status text not null default 'offered'
    check (status in ('offered', 'accepted', 'rejected', 'cancelled', 'expired')),
  offered_at timestamptz not null default now(),
  responded_at timestamptz,
  expires_at timestamptz not null,
  rejection_reason text
    check (rejection_reason is null or char_length(rejection_reason) <= 500),
  offered_by uuid references public.profiles (id) on delete set null,
  note text
    check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint driver_booking_offers_expiry_check
    check (expires_at >= offered_at)
);

alter table public.driver_booking_offers
  drop constraint if exists driver_booking_offers_expiry_check;
alter table public.driver_booking_offers
  add constraint driver_booking_offers_expiry_check
  check (expires_at >= offered_at);

create index if not exists driver_booking_offers_driver_status_idx
  on public.driver_booking_offers (driver_id, status, offered_at desc);
create index if not exists driver_booking_offers_booking_status_idx
  on public.driver_booking_offers (booking_id, status, offered_at desc);
create index if not exists driver_booking_offers_expiry_idx
  on public.driver_booking_offers (status, expires_at);

create unique index if not exists driver_booking_offers_one_offered_idx
  on public.driver_booking_offers (booking_id)
  where status = 'offered';
create unique index if not exists driver_booking_offers_one_accepted_idx
  on public.driver_booking_offers (booking_id)
  where status = 'accepted';

drop trigger if exists driver_booking_offers_set_updated_at on public.driver_booking_offers;
create trigger driver_booking_offers_set_updated_at
  before update on public.driver_booking_offers
  for each row execute function public.set_updated_at();

create or replace function public.driver_booking_offers_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'offered' and new.status in ('accepted', 'rejected', 'cancelled', 'expired'))
      or (old.status = 'accepted' and new.status = 'cancelled')
    ) then
      raise exception 'CG: Invalid driver offer status change from % to %.', old.status, new.status;
    end if;
  end if;

  if new.status in ('accepted', 'rejected', 'cancelled', 'expired')
    and new.responded_at is null then
    raise exception 'CG: A completed driver offer must include a response time.';
  end if;

  if new.status = 'accepted'
    and new.rejection_reason is not null then
    raise exception 'CG: Accepted offers cannot include a rejection reason.';
  end if;
  if new.status = 'rejected'
    and new.rejection_reason is not null
    and char_length(new.rejection_reason) > 500 then
    raise exception 'CG: Keep the rejection reason under 500 characters.';
  end if;
  if new.responded_at is not null
    and new.responded_at < new.offered_at then
    raise exception 'CG: Offer response time cannot precede the offer time.';
  end if;
  return new;
end;
$$;

drop trigger if exists driver_booking_offers_guard on public.driver_booking_offers;
create trigger driver_booking_offers_guard
  before update on public.driver_booking_offers
  for each row execute function public.driver_booking_offers_guard();

revoke all on function public.driver_booking_offers_guard() from public, anon, authenticated, service_role;

alter table public.driver_booking_offers enable row level security;

drop policy if exists driver_booking_offers_own_select on public.driver_booking_offers;
create policy driver_booking_offers_own_select
  on public.driver_booking_offers
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and exists (
      select 1
      from public.drivers d
      where d.id = driver_booking_offers.driver_id
        and d.user_id = auth.uid()
    )
  );

-- Consistent advisory lock order:
--   booking -> offer -> driver -> vehicle
-- Row locks are taken in the same resource order after advisory locks.

create or replace function public.admin_create_driver_offer(
  p_booking_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid,
  p_expires_at timestamptz,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_offer_id uuid;
  v_conflict_ref text;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
begin
  if not public.is_admin() then
    raise exception 'CG: Admin access is required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cg:booking:' || p_booking_id::text, 0));

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;
  if v_booking.status not in ('pending_assignment', 'submitted', 'awaiting_driver', 'driver_assigned') then
    raise exception 'CG: This booking is not available for a driver offer.';
  end if;
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'CG: Offer expiry must be in the future.';
  end if;

  perform public.lock_active_driver_booking_offers(p_booking_id);
  perform pg_advisory_xact_lock(hashtextextended('cg:driver:' || p_driver_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cg:vehicle:' || p_vehicle_id::text, 0));

  select * into v_driver
  from public.drivers
  where id = p_driver_id
  for update;
  if not found
    or not v_driver.is_verified
    or not v_driver.is_active
    or v_driver.user_id is null
    or not exists (
      select 1
      from public.profiles p
      where p.id = v_driver.user_id
        and p.role = 'driver'
        and p.status = 'active'
    ) then
    raise exception 'CG: Only linked, verified, active drivers can receive offers.';
  end if;

  select * into v_vehicle
  from public.vehicles
  where id = p_vehicle_id
  for update;
  if not found or not v_vehicle.is_verified or not v_vehicle.is_active then
    raise exception 'CG: Only verified, active vehicles can be offered.';
  end if;
  if v_vehicle.vehicle_category_id <> v_booking.vehicle_category_id then
    raise exception 'CG: The selected vehicle category does not match this booking.';
  end if;
  if v_vehicle.seat_capacity < v_booking.passengers then
    raise exception 'CG: The selected vehicle does not have enough seats.';
  end if;
  if v_vehicle.assigned_driver_id is not null
    and v_vehicle.assigned_driver_id <> v_driver.id then
    raise exception 'CG: This vehicle is assigned to another driver.';
  end if;

  if not exists (
    select 1
    from public.driver_availability a
    where a.driver_id = v_driver.id
      and a.is_online = true
      and a.current_vehicle_id = v_vehicle.id
      and (a.available_from is null or a.available_from <= now())
      and (a.available_until is null or a.available_until >= now())
  ) then
    raise exception 'CG: The driver is not currently available for this vehicle.';
  end if;

  if exists (
    select 1
    from public.driver_booking_offers o
    where o.booking_id = p_booking_id
      and o.status in ('offered', 'accepted')
  ) then
    raise exception 'CG: This booking already has an active or accepted offer.';
  end if;

  select b.reference into v_conflict_ref
  from public.bookings b
  where b.id <> v_booking.id
    and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
    and (b.assigned_vehicle_id = p_vehicle_id or b.assigned_driver_id = p_driver_id)
    and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
  limit 1;

  if v_conflict_ref is null then
    select ob.reference into v_conflict_ref
    from public.driver_booking_offers o
    join public.bookings ob on ob.id = o.booking_id
    where o.booking_id <> v_booking.id
      and o.status in ('offered', 'accepted')
      and (o.vehicle_id = p_vehicle_id or o.driver_id = p_driver_id)
      and abs(extract(epoch from (ob.pickup_at - v_booking.pickup_at))) < 10800
    limit 1;
  end if;

  if v_conflict_ref is not null then
    raise exception 'CG: Vehicle or driver has a conflicting booking or offer (%) within 3 hours.',
      v_conflict_ref;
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
    p_driver_id,
    p_vehicle_id,
    'offered',
    now(),
    p_expires_at,
    auth.uid(),
    v_note
  )
  returning id into v_offer_id;

  perform set_config(
    'cg.note',
    coalesce(v_note, 'Driver and vehicle offered: ' || v_driver.full_name || ' (' || v_vehicle.registration_number || ')'),
    true
  );

  update public.bookings
  set assigned_driver_id = p_driver_id,
      assigned_vehicle_id = p_vehicle_id,
      status = 'driver_assigned',
      confirmed_at = null
  where id = p_booking_id;

  insert into public.notifications (user_id, booking_id, title, body)
  values (
    v_driver.user_id,
    p_booking_id,
    'New trip request',
    'Trip ' || v_booking.reference || ' was offered to you.'
  );

  insert into public.notifications (user_id, booking_id, title, body)
  select p.id, p_booking_id, 'Trip offered',
         'Trip ' || v_booking.reference || ' was offered to ' || v_driver.full_name || '.'
  from public.profiles p
  where p.role = 'admin' and p.status = 'active';

  return v_offer_id;
end;
$$;

-- ---------------------------------------------------------------- 5. Driver read-only RLS

drop policy if exists bookings_driver_select on public.bookings;
create policy bookings_driver_select
  on public.bookings
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and exists (
      select 1
      from public.driver_booking_offers o
      join public.drivers d on d.id = o.driver_id
      where o.booking_id = bookings.id
        and d.user_id = auth.uid()
        and o.status in ('offered', 'accepted')
    )
  );

drop policy if exists booking_history_driver_select on public.booking_status_history;
create policy booking_history_driver_select
  on public.booking_status_history
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and exists (
      select 1
      from public.driver_booking_offers o
      join public.drivers d on d.id = o.driver_id
      where o.booking_id = booking_status_history.booking_id
        and d.user_id = auth.uid()
        and o.status in ('offered', 'accepted')
    )
  );

drop policy if exists drivers_own_select on public.drivers;
create policy drivers_own_select
  on public.drivers
  for select
  to authenticated
  using (
    public.is_authenticated_driver()
    and user_id = auth.uid()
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
      or exists (
        select 1
        from public.driver_availability a
        join public.drivers d on d.id = a.driver_id
        where d.user_id = auth.uid()
          and a.current_vehicle_id = vehicles.id
      )
    )
  );

-- ---------------------------------------------------------------- 6. Final least-privilege grants

revoke all on function public.admin_create_driver_offer(uuid, uuid, uuid, timestamptz, text)
  from public, anon, authenticated;
revoke all on function public.driver_accept_booking_offer(uuid)
  from public, anon, authenticated;
revoke all on function public.driver_reject_booking_offer(uuid, text)
  from public, anon, authenticated;
revoke all on function public.admin_cancel_driver_offer(uuid, text)
  from public, anon, authenticated;

grant execute on function public.admin_create_driver_offer(uuid, uuid, uuid, timestamptz, text)
  to authenticated;
grant execute on function public.driver_accept_booking_offer(uuid)
  to authenticated;
grant execute on function public.driver_reject_booking_offer(uuid, text)
  to authenticated;
grant execute on function public.admin_cancel_driver_offer(uuid, text)
  to authenticated;

revoke all on public.driver_booking_offers from public, anon, authenticated;
grant select on public.driver_booking_offers to authenticated;
