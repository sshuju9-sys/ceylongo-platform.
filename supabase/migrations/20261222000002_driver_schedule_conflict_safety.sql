-- Use pickup-time availability and conservatively reserve each resource until
-- its existing active trip or offer is completed/cancelled.

create or replace function public.driver_booking_resource_conflict(
  p_booking_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select active_conflict.reference
  from (
    select b.reference
    from public.bookings b
    where b.id <> p_booking_id
      and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
      and (b.assigned_driver_id = p_driver_id or b.assigned_vehicle_id = p_vehicle_id)

    union all

    select ob.reference
    from public.driver_booking_offers o
    join public.bookings ob on ob.id = o.booking_id
    where o.booking_id <> p_booking_id
      and o.status in ('offered', 'accepted')
      and (o.driver_id = p_driver_id or o.vehicle_id = p_vehicle_id)
  ) active_conflict
  limit 1;
$$;

revoke all on function public.driver_booking_resource_conflict(uuid, uuid, uuid)
  from public, anon, authenticated, service_role;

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
     and (a.available_from is null or a.available_from <= v_booking.pickup_at)
     and (a.available_until is null or a.available_until >= v_booking.pickup_at)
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
        and (a.available_from is null or a.available_from <= v_booking.pickup_at)
        and (a.available_until is null or a.available_until >= v_booking.pickup_at)
    ) then
      continue;
    end if;

    v_conflict_ref := public.driver_booking_resource_conflict(
      p_booking_id,
      v_driver.id,
      v_vehicle.id
    );
    if v_conflict_ref is not null then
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

revoke all on function public.dispatch_next_driver_offer(uuid)
  from public, anon, authenticated, service_role;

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
      and (a.available_from is null or a.available_from <= v_booking.pickup_at)
      and (a.available_until is null or a.available_until >= v_booking.pickup_at)
  ) then
    raise exception 'CG: The driver is not available for this vehicle at the scheduled pickup time.';
  end if;

  if exists (
    select 1
    from public.driver_booking_offers o
    where o.booking_id = p_booking_id
      and o.status in ('offered', 'accepted')
  ) then
    raise exception 'CG: This booking already has an active or accepted offer.';
  end if;

  v_conflict_ref := public.driver_booking_resource_conflict(
    p_booking_id,
    v_driver.id,
    v_vehicle.id
  );
  if v_conflict_ref is not null then
    raise exception 'CG: The driver or vehicle is reserved by active trip %.', v_conflict_ref;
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
      and (a.available_from is null or a.available_from <= v_booking.pickup_at)
      and (a.available_until is null or a.available_until >= v_booking.pickup_at)
  ) then
    raise exception 'CG: You must be available for the assigned vehicle at the scheduled pickup time.';
  end if;

  v_conflict_ref := public.driver_booking_resource_conflict(
    v_booking.id,
    v_driver.id,
    v_vehicle.id
  );
  if v_conflict_ref is not null then
    raise exception 'CG: The driver or vehicle is reserved by active trip %.', v_conflict_ref;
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
        and (a.available_from is null or a.available_from <= v_booking.pickup_at)
        and (a.available_until is null or a.available_until >= v_booking.pickup_at)
    ) then
      raise exception 'CG: Confirmation requires availability at the scheduled pickup time.';
    end if;
  end if;

  v_conflict_ref := public.driver_booking_resource_conflict(
    v_booking.id,
    v_driver.id,
    v_vehicle.id
  );
  if v_conflict_ref is not null then
    raise exception 'CG: The driver or vehicle is reserved by active trip %.', v_conflict_ref;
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
        and (a.available_from is null or a.available_from <= v_booking.pickup_at)
        and (a.available_until is null or a.available_until >= v_booking.pickup_at)
    ) then
      raise exception 'CG: The assigned driver is not available at the scheduled pickup time.';
    end if;

    v_conflict_ref := public.driver_booking_resource_conflict(
      v_booking.id,
      v_driver.id,
      v_vehicle.id
    );
    if v_conflict_ref is not null then
      raise exception 'CG: The driver or vehicle is reserved by active trip %.', v_conflict_ref;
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
