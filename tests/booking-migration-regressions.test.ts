import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const fareFix = readFileSync(
  "supabase/migrations/20261222000001_fare_snapshot_permission_fixes.sql",
  "utf8",
);
const dispatchFix = readFileSync(
  "supabase/migrations/20261222000002_driver_schedule_conflict_safety.sql",
  "utf8",
);

function functionSql(source: string, name: string): string {
  const definition = source.match(
    new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`, "i"),
  )?.[0];
  assert.ok(definition, `${name} definition should exist in the additive migration`);
  return definition;
}

test("service role can read fare rows but receives no fare write grants", () => {
  assert.match(fareFix, /revoke all on public\.vehicle_category_fares from service_role/i);
  assert.match(fareFix, /grant select on public\.vehicle_category_fares to service_role/i);
  assert.doesNotMatch(
    fareFix,
    /grant\s+(?:insert|update|delete|all)[\s\S]*?on public\.vehicle_category_fares[\s\S]*?to service_role/i,
  );
});

test("manual fare snapshots compare SQL NULL distance with JSON null", () => {
  const guard = functionSql(fareFix, "bookings_fare_snapshot_guard");
  assert.match(guard, /snapshot_distance := coalesce\(to_jsonb\(new\.distance_meters\), 'null'::jsonb\)/i);
  assert.equal((guard.match(/-> 'distanceMeters' is distinct from snapshot_distance/gi) ?? []).length, 2);
});

test("availability is checked at pickup and resources are reserved without guessed durations", () => {
  const availabilityFunctions = [
    "dispatch_next_driver_offer",
    "admin_create_driver_offer",
    "driver_accept_booking_offer",
    "admin_assign_booking",
    "admin_set_booking_status",
  ];

  for (const name of availabilityFunctions) {
    const definition = functionSql(dispatchFix, name);
    assert.match(definition, /available_from is null or a\.available_from <= v_booking\.pickup_at/i, name);
    assert.match(definition, /available_until is null or a\.available_until >= v_booking\.pickup_at/i, name);
    assert.doesNotMatch(definition, /available_(?:from|until).*now\(\)/i, name);
  }

  const conflictCheck = functionSql(dispatchFix, "driver_booking_resource_conflict");
  assert.match(conflictCheck, /status in \('driver_assigned', 'driver_confirmed', 'in_progress'\)/i);
  assert.match(conflictCheck, /status in \('offered', 'accepted'\)/i);
  assert.doesNotMatch(conflictCheck, /pickup_at|10800|interval/i);

  for (const name of ["dispatch_next_driver_offer", "admin_create_driver_offer", "driver_accept_booking_offer"]) {
    assert.match(functionSql(dispatchFix, name), /driver_booking_resource_conflict/i, name);
  }
});

test("additive migrations do not rewrite historical estimated fares", () => {
  assert.doesNotMatch(`${fareFix}\n${dispatchFix}`, /set estimated_fare\s*=/i);
});
