import "server-only";

import { fetchGoogleRouteDistanceMeters } from "@/lib/fare-routes";
import type { CustomerBookingType } from "@/lib/types";
import type { createClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;
type RoutePoint = { latitude: number; longitude: number };

export interface FareRouteInput {
  booking_type: CustomerBookingType;
  pickup_location_id?: string | null;
  destination_location_id?: string | null;
  airport_id?: string | null;
}

async function getLocationPoint(client: ServerSupabaseClient, id: string): Promise<RoutePoint | null> {
  const { data, error } = await client
    .from("service_locations")
    .select("latitude, longitude")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    console.error("[fare:route-location]", error.message);
    return null;
  }
  return data ? { latitude: Number(data.latitude), longitude: Number(data.longitude) } : null;
}

async function getAirportPoint(client: ServerSupabaseClient, id: string): Promise<RoutePoint | null> {
  const { data, error } = await client
    .from("airports")
    .select("latitude, longitude")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    console.error("[fare:route-airport]", error.message);
    return null;
  }
  return data ? { latitude: Number(data.latitude), longitude: Number(data.longitude) } : null;
}

async function getRoutePoints(
  client: ServerSupabaseClient,
  input: FareRouteInput,
): Promise<{ origin: RoutePoint; destination: RoutePoint } | null> {
  if (input.booking_type === "airport_pickup" && input.airport_id && input.destination_location_id) {
    const [origin, destination] = await Promise.all([
      getAirportPoint(client, input.airport_id),
      getLocationPoint(client, input.destination_location_id),
    ]);
    return origin && destination ? { origin, destination } : null;
  }
  if (input.booking_type === "airport_drop" && input.pickup_location_id && input.airport_id) {
    const [origin, destination] = await Promise.all([
      getLocationPoint(client, input.pickup_location_id),
      getAirportPoint(client, input.airport_id),
    ]);
    return origin && destination ? { origin, destination } : null;
  }
  if (
    input.booking_type === "local" &&
    input.pickup_location_id &&
    input.destination_location_id &&
    input.pickup_location_id !== input.destination_location_id
  ) {
    const [origin, destination] = await Promise.all([
      getLocationPoint(client, input.pickup_location_id),
      getLocationPoint(client, input.destination_location_id),
    ]);
    return origin && destination ? { origin, destination } : null;
  }
  return null;
}

export async function getBookingRouteDistanceMeters(
  client: ServerSupabaseClient,
  input: FareRouteInput,
): Promise<number | null> {
  if (!process.env.GOOGLE_MAPS_API_KEY?.trim()) return null;
  const points = await getRoutePoints(client, input);
  if (!points) return null;
  return fetchGoogleRouteDistanceMeters(points.origin, points.destination, fetch, process.env.GOOGLE_MAPS_API_KEY.trim());
}
