import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migrationPath = "supabase/migrations/20261221000001_customer_booking_dispatch.sql";
const migration = readFileSync(migrationPath, "utf8");
const driverFoundation = readFileSync("supabase/migrations/20261220000001_driver_portal_foundation.sql", "utf8");

test("booking creation starts sequential dispatch and no-driver bookings remain pending", () => {
  assert.match(migration, /after insert or update of status on public\.bookings/);
  assert.match(migration, /tg_op = 'INSERT' and new\.status = 'pending_assignment'/);
  assert.match(migration, /set status = 'pending_assignment'/);
  assert.match(migration, /'No driver available'/);
});

test("dispatch limits each booking to one eligible, conflict-free driver offer", () => {
  assert.match(migration, /join public\.profiles p[\s\S]*p\.role = 'driver'[\s\S]*p\.status = 'active'/);
  assert.match(migration, /v\.seat_capacity >= v_booking\.passengers/);
  assert.match(migration, /a\.is_online/);
  assert.match(driverFoundation, /driver_booking_offers_one_offered_idx/);
  assert.match(migration, /status in \('offered', 'accepted'\)/);
  assert.match(migration, /cg:booking:[\s\S]*cg:driver:[\s\S]*cg:vehicle:/);
});

test("driver offer expiry is configurable and scheduled for automatic processing", () => {
  assert.match(migration, /driver_offer_expiry_seconds/);
  assert.match(migration, /between 15 and 3600 seconds/i);
  assert.match(migration, /create extension if not exists pg_cron/);
  assert.match(migration, /cron\.schedule\([\s\S]*'\* \* \* \* \*'[\s\S]*expire_driver_booking_offers/);
});

test("fare confirmation compares the server-recalculated fare inside the booking transaction", () => {
  assert.match(migration, /revoke insert on public\.bookings from anon, authenticated/);
  assert.match(migration, /create or replace function public\.create_guest_booking_with_confirmed_fare/);
  assert.match(migration, /public\.create_guest_booking_with_fare\(/);
  assert.match(migration, /p_confirmed_fare is distinct from v_created\.estimated_fare/);
  assert.match(migration, /grant execute on function public\.create_guest_booking_with_confirmed_fare/);
});

test("booking confirmation requires an accepted offer from the assigned driver and vehicle", () => {
  assert.match(migration, /create trigger bookings_confirmed_offer_guard[\s\S]*before update of status on public\.bookings/);
  assert.match(migration, /o\.driver_id = new\.assigned_driver_id[\s\S]*o\.vehicle_id = new\.assigned_vehicle_id[\s\S]*o\.status = 'accepted'/);
  assert.match(migration, /revoke all on function public\.admin_assign_booking[\s\S]*from public, anon, authenticated/);
});
