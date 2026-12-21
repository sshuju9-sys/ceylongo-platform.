import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateFare } from "@/lib/fare";
import { getBookingRouteDistanceMeters } from "@/lib/fare-server";
import { createFareQuoteToken } from "@/lib/fare-quote-token";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const routeSchema = z.object({
  booking_type: z.enum(["airport_pickup", "airport_drop", "local"]),
  pickup_location_id: z.string().uuid().nullable().optional(),
  destination_location_id: z.string().uuid().nullable().optional(),
  airport_id: z.string().uuid().nullable().optional(),
}).superRefine((route, context) => {
  if (route.booking_type === "airport_pickup" && (!route.airport_id || !route.destination_location_id)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Select an airport and destination." });
  }
  if (route.booking_type === "airport_drop" && (!route.airport_id || !route.pickup_location_id)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["pickup_location_id"], message: "Select a pickup location and airport." });
  }
  if (route.booking_type === "local" && (!route.pickup_location_id || !route.destination_location_id)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Select both trip locations." });
  }
  if (route.booking_type === "local" && route.pickup_location_id === route.destination_location_id) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Choose different pickup and destination locations." });
  }
});

function manualQuote(message: string) {
  return NextResponse.json({ status: "manual_quote_required", message });
}

export async function POST(request: Request) {
  const ip = await getClientIp();
  const limit = checkRateLimit(`fare-quote:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many fare requests. Please wait ${limit.retryAfterSec} seconds.` },
      { status: 429 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = routeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Choose a valid route." }, { status: 400 });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Secure fare confirmation is not configured." }, { status: 503 });
  }

  const supabase = await createClient();
  const distanceMeters = await getBookingRouteDistanceMeters(supabase, parsed.data);
  if (distanceMeters === null) {
    return manualQuote("Automatic route pricing is unavailable for this trip. A manual quotation is required.");
  }

  const [{ data: settings, error: settingsError }, { data: categories, error: categoriesError }] = await Promise.all([
    supabase
      .from("vehicle_category_fares")
      .select("vehicle_category_id, base_fare, price_per_km, minimum_fare, additional_charges")
      .eq("is_enabled", true),
    supabase.from("vehicle_categories").select("id, name").eq("is_active", true),
  ]);
  if (settingsError || categoriesError) {
    console.error("[fare:quote]", settingsError?.message ?? categoriesError?.message);
    return NextResponse.json({ error: "Could not load fare settings." }, { status: 503 });
  }

  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const quotes = (settings ?? [])
    .filter((setting) => categoryNames.has(setting.vehicle_category_id))
    .map((setting) => {
      const fare = calculateFare(distanceMeters, {
        base_fare: Number(setting.base_fare),
        price_per_km: Number(setting.price_per_km),
        minimum_fare: Number(setting.minimum_fare),
        additional_charges: Number(setting.additional_charges),
      });
      return {
        vehicle_category_id: setting.vehicle_category_id,
        vehicle_category_name: categoryNames.get(setting.vehicle_category_id)!,
        ...fare,
        quote_token: createFareQuoteToken(parsed.data, setting.vehicle_category_id, distanceMeters, fare.finalFare),
      };
    });

  if (quotes.length === 0) {
    return manualQuote("No automatic fare is configured for this route. A manual quotation is required.");
  }

  return NextResponse.json({ status: "quoted", distanceMeters, quotes });
}
