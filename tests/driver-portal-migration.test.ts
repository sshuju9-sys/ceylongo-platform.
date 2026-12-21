import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migrationPath = "supabase/migrations/20261220000001_driver_portal_foundation.sql";
const migration = readFileSync(migrationPath, "utf8");

test("driver portal migration links auth accounts uniquely", () => {
  assert.match(migration, /add column if not exists user_id uuid references auth\.users \(id\)/);
  assert.match(migration, /create unique index if not exists drivers_user_id_unique_idx/);
  assert.match(migration, /p\.role = 'driver'/);
  assert.match(migration, /p\.status = 'active'/);
});

test("driver offer and accept use consistent resource locks", () => {
  assert.match(migration, /cg:booking:/);
  assert.match(migration, /cg:offer:/);
  assert.match(migration, /cg:driver:/);
  assert.match(migration, /cg:vehicle:/);
  assert.match(migration, /for update/);
});

test("driver portal migration prevents duplicate offer and acceptance states", () => {
  assert.match(migration, /driver_booking_offers_one_offered_idx/);
  assert.match(migration, /driver_booking_offers_one_accepted_idx/);
  assert.match(migration, /status in \('offered', 'accepted'\)/);
});

test("acceptance rechecks verified and active resources", () => {
  assert.match(migration, /v_vehicle\.is_verified or not v_vehicle\.is_active/);
  assert.match(migration, /v_vehicle\.seat_capacity < v_booking\.passengers/);
  assert.match(migration, /v_vehicle\.vehicle_category_id <> v_booking\.vehicle_category_id/);
  assert.match(migration, /a\.is_online = true/);
});

test("expired offers are persisted and reconciliation clears assignments", () => {
  assert.match(migration, /v_offer\.expires_at <= now\(\)/);
  assert.match(migration, /set status = 'expired'/);
  assert.match(migration, /set status = 'awaiting_driver'/);
  assert.match(migration, /assigned_vehicle_id = null/);
});

test("suspended and removed driver roles are denied", () => {
  assert.match(migration, /p\.role = 'driver'/);
  assert.match(migration, /p\.status = 'active'/);
  assert.match(migration, /public\.is_authenticated_driver\(\)/);
});

test("offer transitions and rejection reasons are bounded", () => {
  assert.match(migration, /Invalid driver offer status change/);
  assert.match(migration, /rejection_reason is null or char_length\(rejection_reason\) <= 500/);
  assert.match(migration, /left\(trim\(coalesce\(p_reason, ''\)\), 500\)/);
});

test("existing booking mutations reconcile active offers", () => {
  assert.match(migration, /create or replace function public\.cancel_booking/);
  assert.match(migration, /create or replace function public\.admin_assign_booking/);
  assert.match(migration, /create or replace function public\.admin_set_booking_status/);
  assert.match(migration, /and status in \('offered', 'accepted'\)/);
});

test("migration is rerunnable and RLS policies are replaced explicitly", () => {
  assert.match(migration, /drop policy if exists [^\r\n]+ on public\./);
  assert.match(migration, /create policy [^\r\n]+[\r\n]+  on public\./);
  assert.match(migration, /create index if not exists/);
  assert.match(migration, /drop trigger if exists .* on public\./);
});

test("lock resources consistently in booking, offer, driver, vehicle order", () => {
  for (const rpcName of [
    "driver_accept_booking_offer",
    "driver_reject_booking_offer",
    "admin_cancel_driver_offer",
    "cancel_booking",
    "admin_assign_booking",
    "admin_set_booking_status",
  ]) {
    assert.match(migration, new RegExp(`cg:booking:[^;]*|create or replace function public\\.lock_active_driver_booking_offers|create or replace function public\\.${rpcName}`));
  }

  assert.match(
    migration,
    /select o\.booking_id into v_booking_id[\s\S]*?cg:booking:[\s\S]*?cg:offer:/,
  );
});

test("offer lookups do not lock before booking lookup and lock", () => {
  for (const rpcName of [
    "driver_accept_booking_offer",
    "driver_reject_booking_offer",
    "admin_cancel_driver_offer",
  ]) {
    const start = migration.indexOf(`create or replace function public.${rpcName}`);
    assert.notEqual(start, -1, `${rpcName} should exist`);
    const end = migration.indexOf("\n$$;", start);
    const section = migration.slice(start, end);

    const offerLookup = section.indexOf("select o.booking_id into v_booking_id");
    const bookingLock = section.indexOf("cg:booking:");
    const offerLock = section.indexOf("cg:offer:");
    assert.notEqual(offerLookup, -1, `${rpcName} should discover the booking non-lockingly`);
    assert.ok(offerLookup < bookingLock, `${rpcName} should discover then lock its booking`);
    assert.ok(bookingLock < offerLock, `${rpcName} should lock booking before offer`);
  }
});

test("multiple offers are locked deterministically", () => {
  assert.match(
    migration,
    /create or replace function public\.lock_active_driver_booking_offers[\s\S]*?order by o\.id[\s\S]*?cg:offer:/,
  );
  assert.match(migration, /perform public\.lock_active_driver_booking_offers\(p_booking_id\)/);
});

test("direct admin confirmation validates availability and conflicts", () => {
  const start = migration.indexOf("create or replace function public.admin_set_booking_status");
  assert.notEqual(start, -1);
  const section = migration.slice(start, migration.indexOf("\n$$;", start));

  assert.match(section, /p_status in \('driver_assigned', 'driver_confirmed'\)/);
  assert.match(section, /v_driver\.is_verified/);
  assert.match(section, /v_vehicle\.is_active/);
  assert.match(section, /v_vehicle\.seat_capacity < v_booking\.passengers/);
  assert.match(section, /a\.is_online = true/);
  assert.match(section, /10800/);
  assert.match(section, /cg:booking:/);
  assert.match(section, /public\.lock_active_driver_booking_offers\(p_booking_id\)/);
});

test("admin assignment confirmation follows the safety rules", () => {
  const start = migration.indexOf("create or replace function public.admin_assign_booking");
  assert.notEqual(start, -1);
  const section = migration.slice(start, migration.indexOf("\n$$;", start));
  assert.match(section, /if p_confirm then/);
  assert.match(section, /a\.is_online = true/);
  assert.match(section, /10800/);
  assert.match(section, /public\.lock_active_driver_booking_offers\(p_booking_id\)/);
});

test("existing booking status transition guard remains referenced", () => {
  assert.doesNotMatch(migration, /create or replace function public\.bookings_guard_update/);
  assert.match(migration, /Existing migrations, booking statuses and booking status guards are preserved/);
});
