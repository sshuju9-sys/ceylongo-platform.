export type MapProviderId = "corridor_svg" | "osm_embed" | "mapbox";

export interface MapProviderConfig {
  provider: MapProviderId;
  configured: boolean;
  label: string;
}

export interface MapPoint {
  label: string;
  labelTa?: string;
  lat: number;
  lon: number;
  kind: "pickup" | "destination" | "airport" | "corridor";
}

export function getMapProviderConfig(): MapProviderConfig {
  const requested = (process.env.NEXT_PUBLIC_MAP_PROVIDER || "").toLowerCase();
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim();

  if (requested === "mapbox" && mapboxToken) {
    return { provider: "mapbox", configured: true, label: "Mapbox" };
  }
  if (requested === "osm" || requested === "openstreetmap") {
    return { provider: "osm_embed", configured: true, label: "OpenStreetMap" };
  }
  if (mapboxToken) {
    return { provider: "mapbox", configured: true, label: "Mapbox" };
  }
  return {
    provider: "corridor_svg",
    configured: false,
    label: "Verified Corridor Coordinates View",
  };
}

/** Great-circle (haversine) straight-line distance in km. Never claims to be road distance. */
export function directDistanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
