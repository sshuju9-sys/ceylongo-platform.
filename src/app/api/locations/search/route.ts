import { NextResponse, type NextRequest } from "next/server";
import { defaultLocationProvider } from "@/lib/locations/provider";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ip = await getClientIp();
  const limit = checkRateLimit(`loc-search:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment.", items: [] },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) {
    return NextResponse.json({ items: [], query: q, minLengthRequired: true, source: "database", migrationPending: false });
  }

  const result = await defaultLocationProvider.search(q, 18);
  return NextResponse.json({
    items: result.items,
    query: q,
    minLengthRequired: false,
    source: result.source,
    migrationPending: result.migrationPending,
  });
}
