-- Public driver partner applications. Application files remain in a private bucket;
-- only server-side routes with the service role can upload or create short-lived links.

create table public.driver_applications (
  id uuid primary key default gen_random_uuid(),
  reference text unique,
  access_token_hash text not null,
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'under_verification', 'approved', 'rejected')),
  full_name text,
  phone text,
  whatsapp_number text,
  home_area text,
  vehicle_category_id uuid references public.vehicle_categories (id) on delete restrict,
  vehicle_seat_capacity integer,
  vehicle_registration_number text,
  vehicle_make_model text,
  airport_pickup boolean,
  airport_drop boolean,
  preferred_service_areas text[],
  available_days text[],
  files jsonb not null default '{}'::jsonb,
  rejection_reason text,
  driver_id uuid references public.drivers (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status = 'draft' or (
    reference is not null
    and full_name is not null
    and phone is not null
    and whatsapp_number is not null
    and home_area is not null
    and vehicle_category_id is not null
    and vehicle_seat_capacity is not null
    and vehicle_registration_number is not null
    and vehicle_make_model is not null
    and airport_pickup is not null
    and airport_drop is not null
    and preferred_service_areas is not null
    and available_days is not null
    and submitted_at is not null
  ))
);

create index driver_applications_status_created_idx
  on public.driver_applications (status, created_at desc);
create trigger driver_applications_set_updated_at before update on public.driver_applications
  for each row execute function public.set_updated_at();

alter table public.driver_applications enable row level security;
create policy driver_applications_admin_select on public.driver_applications
  for select to authenticated using (public.is_admin());

revoke all on public.driver_applications from anon, authenticated;
grant select (
  id, reference, status, full_name, phone, whatsapp_number, home_area,
  vehicle_category_id, vehicle_seat_capacity, vehicle_registration_number, vehicle_make_model,
  airport_pickup, airport_drop, preferred_service_areas, available_days,
  files, rejection_reason, driver_id, vehicle_id, created_at, submitted_at, updated_at
) on public.driver_applications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'driver-application-files',
  'driver-application-files',
  false,
  3145728,
  array['image/jpeg', 'image/png', 'application/pdf']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.admin_review_driver_application(
  p_application_id uuid,
  p_status text,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.driver_applications%rowtype;
  matched_driver_id uuid;
  matched_vehicle_id uuid;
  matched_vehicle_driver_id uuid;
  category_seats integer;
  phone_digits text;
  vehicle_registration text;
begin
  if not public.is_admin() then
    raise exception 'CG: Admin access is required.';
  end if;
  if p_status not in ('pending_review', 'under_verification', 'approved', 'rejected') then
    raise exception 'CG: Select a valid application status.';
  end if;
  if p_status = 'rejected' and nullif(btrim(p_rejection_reason), '') is null then
    raise exception 'CG: Add a rejection reason.';
  end if;
  if p_rejection_reason is not null and char_length(p_rejection_reason) > 1000 then
    raise exception 'CG: Keep the rejection reason under 1000 characters.';
  end if;

  select * into app
  from public.driver_applications
  where id = p_application_id and status <> 'draft'
  for update;
  if not found then
    raise exception 'CG: Application not found.';
  end if;

  if p_status = 'approved' then
    phone_digits := right(regexp_replace(app.phone, '[^0-9]', '', 'g'), 9);
    vehicle_registration := upper(app.vehicle_registration_number);

    perform pg_advisory_xact_lock(hashtextextended(phone_digits, 0));
    perform pg_advisory_xact_lock(hashtextextended(vehicle_registration, 0));

    select id into matched_driver_id
    from public.drivers
    where right(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = phone_digits
    order by created_at, id
    limit 1
    for update;

    if matched_driver_id is null then
      insert into public.drivers (full_name, phone, home_area, is_verified, is_active)
      values (app.full_name, app.phone, app.home_area, true, true)
      returning id into matched_driver_id;
    else
      update public.drivers
      set full_name = app.full_name,
          phone = app.phone,
          home_area = app.home_area,
          is_verified = true,
          is_active = true
      where id = matched_driver_id;
    end if;

    select max_passengers into category_seats
    from public.vehicle_categories
    where id = app.vehicle_category_id and is_active = true;
    if category_seats is null then
      raise exception 'CG: The selected vehicle category is no longer available.';
    end if;
    if app.vehicle_seat_capacity < 1 or app.vehicle_seat_capacity > 60 then
      raise exception 'CG: Enter a valid vehicle seat capacity.';
    end if;

    select id, assigned_driver_id into matched_vehicle_id, matched_vehicle_driver_id
    from public.vehicles
    where upper(registration_number) = vehicle_registration
    limit 1
    for update;

    if matched_vehicle_id is not null and matched_vehicle_driver_id is not null
      and matched_vehicle_driver_id <> matched_driver_id then
      raise exception 'CG: This vehicle registration is already linked to another driver.';
    end if;

    if matched_vehicle_id is null then
      insert into public.vehicles (
        vehicle_category_id, registration_number, make_model, seat_capacity,
        assigned_driver_id, is_verified, is_active
      )
      values (
        app.vehicle_category_id, vehicle_registration, app.vehicle_make_model,
        app.vehicle_seat_capacity,
        matched_driver_id, true, true
      )
      returning id into matched_vehicle_id;
    else
      update public.vehicles
      set vehicle_category_id = app.vehicle_category_id,
          registration_number = vehicle_registration,
          make_model = app.vehicle_make_model,
          seat_capacity = app.vehicle_seat_capacity,
          assigned_driver_id = matched_driver_id,
          is_verified = true,
          is_active = true
      where id = matched_vehicle_id;
    end if;
  end if;

  update public.driver_applications
  set status = p_status,
      rejection_reason = case when p_status = 'rejected' then btrim(p_rejection_reason) else null end,
      driver_id = coalesce(matched_driver_id, driver_id),
      vehicle_id = coalesce(matched_vehicle_id, vehicle_id)
  where id = p_application_id;
end;
$$;

revoke execute on function public.admin_review_driver_application(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_review_driver_application(uuid, text, text)
  to authenticated;
