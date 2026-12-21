import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const migration = readFileSync(
  resolve(process.cwd(), "supabase", "migrations", "20261219000002_hybrid_fare_calculator.sql"),
  "utf8",
);

test("manual quote RPC records a provided status and fare snapshot", () => {
  const functionSql = migration.match(
    /create or replace function public\.admin_set_manual_booking_quote\([\s\S]*?\n\$\$;/,
  )?.[0];
  assert.ok(functionSql, "manual quote RPC should exist");
  assert.match(functionSql, /current_quote_status <> 'manual_quote_required'/);
  assert.match(functionSql, /set_config\('cg\.manual_quote_booking_id', p_booking_id::text, true\)/);
  assert.match(functionSql, /estimated_fare = p_estimated_fare,[\s\S]*fare_quote_status = 'manual_quote_provided'/);
  assert.match(functionSql, /'status', 'manual_quote_provided'/);
  assert.match(functionSql, /'distanceMeters', current_distance_meters/);
  assert.match(functionSql, /'manualFare', p_estimated_fare/);
});

test("fare snapshot guard restricts manual completion and keeps snapshots immutable", () => {
  const triggerSql = migration.match(
    /create or replace function public\.bookings_fare_snapshot_guard\(\)[\s\S]*?\n\$\$;/,
  )?.[0];
  assert.ok(triggerSql, "fare snapshot guard should exist");
  assert.match(triggerSql, /admin_writer[\s\S]*manual_quote_booking_id = new\.id::text/);
  assert.match(triggerSql, /old\.fare_quote_status = 'manual_quote_required'/);
  assert.match(triggerSql, /new\.fare_quote_status = 'manual_quote_provided'/);
  assert.match(triggerSql, /new\.fare_breakdown ->> 'manualFare'/);
  assert.match(triggerSql, /Fare snapshots are immutable/);
});
