import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { Airport, ServiceLocation } from "@/lib/types";
import { CORRIDOR_LOCATIONS_SEED, VERIFIED_AIRPORTS_SEED } from "./corridor-seed";

export interface LocationSearchResult {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  alt_names: string[];
  district: string;
  ds_division: string;
  corridor_role: "main_route" | "nearby_connected";
  place_type: string;
  latitude: number;
  longitude: number;
  provider: string;
  provider_place_id: string | null;
}

export interface LocationSearchResponse {
  items: LocationSearchResult[];
  source: "database" | "seed_fallback";
  migrationPending: boolean;
}

export interface LocationProvider {
  search(query: string, limit?: number): Promise<LocationSearchResponse>;
}

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ");
}

function scoreMatch(loc: LocationSearchResult, q: string): number {
  const en = loc.name_en.toLowerCase();
  const ta = loc.name_ta.toLowerCase();
  const alts = (loc.alt_names ?? []).map((a) => a.toLowerCase());
  const ds = loc.ds_division.toLowerCase();
  const dist = loc.district.toLowerCase();

  let score = 0;
  if (en === q || ta === q || alts.includes(q)) score += 100;
  else if (en.startsWith(q) || ta.startsWith(q) || alts.some((a) => a.startsWith(q))) score += 70;
  else if (en.includes(q) || ta.includes(q) || alts.some((a) => a.includes(q))) score += 45;
  else if (ds.includes(q) || dist.includes(q)) score += 20;
  else return 0;

  if (loc.corridor_role === "main_route") score += 8;
  return score;
}

// Helper ranking without changing exported interface
function rankLocations(items: (LocationSearchResult & { sort_order?: number })[], query: string, limit: number): LocationSearchResult[] {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  return items
    .map((item) => ({ item, score: scoreMatch(item, q) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.item.sort_order ?? 100) - (b.item.sort_order ?? 100) || a.item.name_en.localeCompare(b.item.name_en))
    .slice(0, limit)
    .map((x) => x.item);
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "42P01" || err.code === "PGRST205" || /does not exist|schema cache/i.test(err.message ?? "");
}

export class CorridorLocationProvider implements LocationProvider {
  async search(query: string, limit = 15): Promise<LocationSearchResponse> {
    const q = normalizeQuery(query);
    if (q.length < 2) return { items: [], source: "database", migrationPending: false };

    if (isSupabaseConfigured()) {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("service_locations")
        .select("id, slug, name_en, name_ta, alt_names, district, ds_division, corridor_role, place_type, latitude, longitude, provider, provider_place_id, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(500);

      if (!error && data) {
        const ranked = rankLocations(data as (LocationSearchResult & { sort_order?: number })[], q, limit);
        return { items: ranked, source: "database", migrationPending: false };
      }

      if (!isMissingTableError(error)) {
        console.error("[locations] database search error:", error?.message);
      }
    }

    // Verified static corridor fallback ONLY when DB migration has not been applied yet
    const fallbackItems: (LocationSearchResult & { sort_order: number })[] = CORRIDOR_LOCATIONS_SEED.map((l) => ({
      id: `seed:${l.slug}`,
      slug: l.slug,
      name_en: l.name_en,
      name_ta: l.name_ta,
      alt_names: l.alt_names,
      district: l.district,
      ds_division: l.ds_division,
      corridor_role: l.corridor_role,
      place_type: l.place_type,
      latitude: l.latitude,
      longitude: l.longitude,
      provider: l.provider,
      provider_place_id: l.provider_place_id,
      sort_order: l.sort_order,
    }));

    return {
      items: rankLocations(fallbackItems, q, limit),
      source: "seed_fallback",
      migrationPending: true,
    };
  }
}

export const defaultLocationProvider: LocationProvider = new CorridorLocationProvider();

export async function getActiveAirports(): Promise<{ airports: Airport[]; migrationPending: boolean }> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("airports")
      .select("id, code, name_en, name_ta, city, latitude, longitude, is_active, is_default, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (!error && data) {
      return { airports: data as Airport[], migrationPending: false };
    }
    if (!isMissingTableError(error)) {
      console.error("[airports] query failed:", error?.message);
    }
  }

  return {
    airports: VERIFIED_AIRPORTS_SEED.map((a) => ({
      id: `seed-airport:${a.code.toLowerCase()}`,
      ...a,
    })),
    migrationPending: true,
  };
}

export async function getCorridorHighlights(): Promise<{ locations: ServiceLocation[]; migrationPending: boolean }> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("service_locations")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .limit(120);

    if (!error && data) {
      return { locations: data as ServiceLocation[], migrationPending: false };
    }
  }

  return {
    locations: CORRIDOR_LOCATIONS_SEED.map((l) => ({
      id: `seed:${l.slug}`,
      ...l,
      is_active: true,
    })),
    migrationPending: true,
  };
}

/**
 * Optional server-only OpenStreetMap-compatible geocoder helper for Admin verification.
 * Uses GEOCODER_BASE_URL (e.g. self-hosted Nominatim/Photon or commercial OSM provider)
 * when configured. Never relies on public Nominatim for customer production traffic.
 */
export async function lookupSriLankaPlaceForAdmin(query: string): Promise<
  Array<{
    name: string;
    latitude: number;
    longitude: number;
    provider: string;
    provider_place_id: string;
    display_name: string;
  }>
> {
  const baseUrl = process.env.GEOCODER_BASE_URL?.trim();
  if (!baseUrl) return [];

  const q = query.trim();
  if (q.length < 2) return [];

  const url = new URL("/search", baseUrl);
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "lk");
  url.searchParams.set("limit", "5");

  const headers: Record<string, string> = {
    "User-Agent": process.env.GEOCODER_USER_AGENT || "CeylonGo-Admin-Verifier/1.0",
  };
  if (process.env.GEOCODER_API_KEY) {
    headers["Authorization"] = `Bearer ${process.env.GEOCODER_API_KEY}`;
  }

  try {
    const res = await fetch(url.toString(), { headers, cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      name?: string;
      display_name?: string;
      lat?: string | number;
      lon?: string | number;
      place_id?: string | number;
      osm_type?: string;
      osm_id?: string | number;
    }>;
    return data
      .filter((d) => d.lat !== undefined && d.lon !== undefined)
      .map((d) => ({
        name: d.name || q,
        latitude: Number(d.lat),
        longitude: Number(d.lon),
        provider: "osm_compatible",
        provider_place_id: d.osm_type && d.osm_id ? `osm:${d.osm_type}:${d.osm_id}` : String(d.place_id ?? ""),
        display_name: d.display_name || d.name || q,
      }));
  } catch (err) {
    console.error("[geocoder] admin lookup failed:", err);
    return [];
  }
}
