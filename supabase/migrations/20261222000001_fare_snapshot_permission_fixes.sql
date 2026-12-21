-- Repair server-side fare reads and allow NULL route distance in protected snapshots.

revoke all on public.vehicle_category_fares from service_role;
grant select on public.vehicle_category_fares to service_role;

create or replace function public.bookings_fare_snapshot_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  service_writer boolean := auth.role() = 'service_role';
  admin_writer boolean := public.is_admin();
  manual_quote_booking_id text := current_setting('cg.manual_quote_booking_id', true);
  snapshot_distance jsonb;
begin
  snapshot_distance := coalesce(to_jsonb(new.distance_meters), 'null'::jsonb);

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
        or new.fare_breakdown -> 'distanceMeters' is distinct from snapshot_distance then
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
      or new.fare_breakdown -> 'distanceMeters' is distinct from snapshot_distance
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

revoke all on function public.bookings_fare_snapshot_guard()
  from public, anon, authenticated, service_role;
