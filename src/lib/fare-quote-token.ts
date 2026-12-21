import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { FareRouteInput } from "@/lib/fare-server";

const TOKEN_LIFETIME_MS = 5 * 60_000;

const quotePayloadSchema = z.object({
  version: z.literal(1),
  booking_type: z.enum(["airport_pickup", "airport_drop", "local"]),
  pickup_location_id: z.string().uuid().nullable(),
  destination_location_id: z.string().uuid().nullable(),
  airport_id: z.string().uuid().nullable(),
  vehicle_category_id: z.string().uuid(),
  distance_meters: z.number().int().positive().max(1_000_000),
  final_fare: z.number().int().nonnegative(),
  expires_at: z.number().int().positive(),
});

export type FareQuotePayload = z.infer<typeof quotePayloadSchema>;

function getSigningKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to sign fare confirmations.");
  return key;
}

function normalizedRoute(route: FareRouteInput) {
  return {
    booking_type: route.booking_type,
    pickup_location_id: route.pickup_location_id ?? null,
    destination_location_id: route.destination_location_id ?? null,
    airport_id: route.airport_id ?? null,
  };
}

export function createFareQuoteToken(
  route: FareRouteInput,
  vehicleCategoryId: string,
  distanceMeters: number,
  finalFare: number,
): string {
  const payload = quotePayloadSchema.parse({
    version: 1,
    ...normalizedRoute(route),
    vehicle_category_id: vehicleCategoryId,
    distance_meters: distanceMeters,
    final_fare: finalFare,
    expires_at: Date.now() + TOKEN_LIFETIME_MS,
  });
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", getSigningKey()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyFareQuoteToken(token: string): FareQuotePayload | null {
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra !== undefined) return null;

  const expectedSignature = createHmac("sha256", getSigningKey()).update(encoded).digest();
  const actualSignature = Buffer.from(suppliedSignature, "base64url");
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
    return null;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = quotePayloadSchema.safeParse(raw);
  if (!parsed.success || parsed.data.expires_at <= Date.now()) return null;
  return parsed.data;
}

export function fareQuoteMatchesBooking(
  quote: FareQuotePayload,
  route: FareRouteInput,
  vehicleCategoryId: string,
  distanceMeters: number,
): boolean {
  const normalized = normalizedRoute(route);
  return (
    quote.booking_type === normalized.booking_type
    && quote.pickup_location_id === normalized.pickup_location_id
    && quote.destination_location_id === normalized.destination_location_id
    && quote.airport_id === normalized.airport_id
    && quote.vehicle_category_id === vehicleCategoryId
    && quote.distance_meters === distanceMeters
  );
}
