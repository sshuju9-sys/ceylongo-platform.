import assert from "node:assert/strict";
import test from "node:test";
import { calculateFare } from "../src/lib/fare";
import { fetchGoogleRouteDistanceMeters } from "../src/lib/fare-routes";
import { extractGuestBookingInput } from "../src/lib/guest-booking-input";

test("fare uses category-specific settings and applies minimum fare", () => {
  const distanceMeters = 5_000;
  const sedan = calculateFare(distanceMeters, {
    base_fare: 1_000,
    price_per_km: 100,
    minimum_fare: 0,
    additional_charges: 50,
  });
  const van = calculateFare(distanceMeters, {
    base_fare: 2_000,
    price_per_km: 200,
    minimum_fare: 3_500,
    additional_charges: 100,
  });

  assert.equal(sedan.finalFare, 1_550);
  assert.equal(sedan.minimumApplied, false);
  assert.equal(van.subtotal, 3_100);
  assert.equal(van.finalFare, 3_500);
  assert.equal(van.minimumApplied, true);
});

test("Google Routes failures never return an estimated distance", async () => {
  const origin = { latitude: 7.18, longitude: 79.88 };
  const destination = { latitude: 6.93, longitude: 79.85 };
  const notConfigured = await fetchGoogleRouteDistanceMeters(origin, destination, fetch, undefined);
  const failedResponse = await fetchGoogleRouteDistanceMeters(
    origin,
    destination,
    async () => new Response(null, { status: 503 }),
    "test-key",
  );
  const missingRoute = await fetchGoogleRouteDistanceMeters(
    origin,
    destination,
    async () => Response.json({ routes: [] }),
    "test-key",
  );
  const networkError = await fetchGoogleRouteDistanceMeters(
    origin,
    destination,
    async () => {
      throw new Error("offline");
    },
    "test-key",
  );

  assert.equal(notConfigured, null);
  assert.equal(failedResponse, null);
  assert.equal(missingRoute, null);
  assert.equal(networkError, null);
});

test("Google Routes accepts a valid driving distance", async () => {
  const distance = await fetchGoogleRouteDistanceMeters(
    { latitude: 7.18, longitude: 79.88 },
    { latitude: 6.93, longitude: 79.85 },
    async () => Response.json({ routes: [{ distanceMeters: 42_500 }] }),
    "test-key",
  );

  assert.equal(distance, 42_500);
});

test("booking input ignores client-submitted fare and distance values", () => {
  const formData = new FormData();
  formData.set("booking_type", "local");
  formData.set("vehicle_category_id", "category-id");
  formData.set("estimated_fare", "1");
  formData.set("distance_meters", "1");
  formData.set("fare_breakdown", '{"finalFare":1}');

  const input = extractGuestBookingInput(formData);
  assert.equal(input.booking_type, "local");
  assert.equal("estimated_fare" in input, false);
  assert.equal("distance_meters" in input, false);
  assert.equal("fare_breakdown" in input, false);
});
