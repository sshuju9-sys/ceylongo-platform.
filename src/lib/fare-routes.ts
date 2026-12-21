type RoutePoint = { latitude: number; longitude: number };

export async function fetchGoogleRouteDistanceMeters(
  origin: RoutePoint,
  destination: RoutePoint,
  fetcher: typeof fetch = fetch,
  apiKey?: string,
): Promise<number | null> {
  if (!apiKey) return null;

  try {
    const response = await fetcher("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters",
      },
      body: JSON.stringify({
        origin: { location: { latLng: origin } },
        destination: { location: { latLng: destination } },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
        units: "METRIC",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("[fare:google-routes] Request failed with status", response.status);
      return null;
    }

    const result = await response.json() as { routes?: Array<{ distanceMeters?: number }> };
    const distance = result.routes?.[0]?.distanceMeters;
    return Number.isSafeInteger(distance) && distance! > 0 && distance! <= 1_000_000 ? distance! : null;
  } catch (error) {
    console.error(
      "[fare:google-routes]",
      error instanceof Error ? error.name : "Unknown Routes API failure",
    );
    return null;
  }
}
