"use client";

import { directDistanceKm, getMapProviderConfig, type MapPoint } from "@/lib/maps/provider";
import { CORRIDOR_LOCATIONS_SEED } from "@/lib/locations/corridor-seed";

const CORRIDOR_ANCHORS = CORRIDOR_LOCATIONS_SEED.filter(
  (l) =>
    l.corridor_role === "main_route" &&
    [
      "batticaloa-town",
      "kallady",
      "kattankudy",
      "arayampathy",
      "kurukkalamadam",
      "kaluthawalai",
      "kaluwanchikudy",
      "koddaikallar",
      "periyakallar",
      "maruthamunai",
      "kalmunai",
      "sainthamaruthu",
      "karaitivu",
      "nintavur",
      "oluvil",
      "addalaichenai",
      "akkaraipattu",
    ].includes(l.slug)
).sort((a, b) => b.latitude - a.latitude);

// Fixed corridor geographic bounds (Batticaloa North -> Akkaraipattu South)
const MIN_LAT = 7.17;
const MAX_LAT = 7.77;
const MIN_LON = 81.63;
const MAX_LON = 81.89;

function project(lat: number, lon: number, width: number, height: number, pad = 28): { x: number; y: number; inBounds: boolean } {
  const inBounds = lat >= MIN_LAT && lat <= MAX_LAT && lon >= MIN_LON && lon <= MAX_LON;
  const clampedLat = Math.min(MAX_LAT, Math.max(MIN_LAT, lat));
  const clampedLon = Math.min(MAX_LON, Math.max(MIN_LON, lon));
  const x = pad + ((clampedLon - MIN_LON) / (MAX_LON - MIN_LON)) * (width - pad * 2);
  const y = pad + ((MAX_LAT - clampedLat) / (MAX_LAT - MIN_LAT)) * (height - pad * 2);
  return { x, y, inBounds };
}

export function CorridorMap({
  pickup,
  destination,
  lang = "en",
}: {
  pickup?: MapPoint | null;
  destination?: MapPoint | null;
  lang?: "en" | "ta";
}) {
  const config = getMapProviderConfig();
  const width = 420;
  const height = 430;

  const linePts = CORRIDOR_ANCHORS.map((a) => {
    const p = project(a.latitude, a.longitude, width, height);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(" ");

  const pickupPos = pickup ? project(pickup.lat, pickup.lon, width, height) : null;
  const destPos = destination ? project(destination.lat, destination.lon, width, height) : null;
  const straightKm = pickup && destination ? directDistanceKm(pickup, destination) : null;

  // Safe OpenStreetMap bounding box link (no private keys)
  const osmUrl =
    pickup && destination
      ? `https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(pickup.lon, destination.lon) - 0.08}%2C${Math.min(pickup.lat, destination.lat) - 0.08}%2C${Math.max(pickup.lon, destination.lon) + 0.08}%2C${Math.max(pickup.lat, destination.lat) + 0.08}&layer=mapnik`
      : `https://www.openstreetmap.org/export/embed.html?bbox=81.62%2C7.18%2C81.89%2C7.76&layer=mapnik`;

  return (
    <div className="corridor-map-card" aria-label={lang === "ta" ? "சேவை வழித்தட வரைபடம்" : "Service corridor geography"}>
      <div className="corridor-map-head">
        <div>
          <strong>{lang === "ta" ? "மட்டக்களப்பு – அக்கரைப்பற்று சேவை பகுதி" : "Batticaloa – Akkaraipattu Service Area"}</strong>
          <small>
            {config.configured
              ? `${config.label} · ${lang === "ta" ? "சரிபார்க்கப்பட்ட ஆள்கூறுகள்" : "Verified coordinates"}`
              : lang === "ta"
                ? "நேரடி வரைபட சேவை கட்டமைக்கப்படவில்லை · சரிபார்க்கப்பட்ட புவி ஆள்கூறு காட்சி"
                : "External tile provider not configured · Verified coordinate fallback"}
          </small>
        </div>
        {straightKm !== null && (
          <span className="badge badge-info">
            ~{straightKm} km {lang === "ta" ? "(நேர் தூரம்)" : "(direct)"}
          </span>
        )}
      </div>

      {config.provider === "osm_embed" ? (
        <div className="map-iframe-wrap">
          <iframe
            title="Batticaloa to Akkaraipattu OpenStreetMap view"
            src={osmUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      ) : (
        <div className="corridor-svg-wrap">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Batticaloa to Akkaraipattu corridor settlements map">
            <rect width={width} height={height} rx="14" fill="#0B1B33" />
            {/* Ocean shading east side */}
            <path d={`M ${width - 65} 0 L ${width} 0 L ${width} ${height} L ${width - 15} ${height} Z`} fill="rgba(20, 200, 186, 0.1)" />
            {/* Subtle lat/lon reference grid */}
            {[0.25, 0.5, 0.75].map((r) => (
              <line key={r} x1={20} y1={height * r} x2={width - 20} y2={height * r} stroke="rgba(251,247,238,0.08)" strokeDasharray="3 5" />
            ))}

            {/* Corridor spine connecting verified main-route settlements */}
            <polyline fill="none" stroke="rgba(20, 200, 186, 0.45)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={linePts} />

            {/* Verified corridor settlement dots */}
            {CORRIDOR_ANCHORS.map((a) => {
              const p = project(a.latitude, a.longitude, width, height);
              const showLabel = ["batticaloa-town", "kattankudy", "arayampathy", "kaluwanchikudy", "kalmunai", "karaitivu", "nintavur", "addalaichenai", "akkaraipattu"].includes(a.slug);
              return (
                <g key={a.slug}>
                  <circle cx={p.x} cy={p.y} r={showLabel ? 4 : 2.5} fill="#14C8BA" opacity={showLabel ? 0.95 : 0.6} />
                  {showLabel && (
                    <text x={p.x - 8} y={p.y + 3} textAnchor="end" fill="rgba(251,247,238,0.78)" fontSize="10" fontWeight="600">
                      {lang === "ta" && a.name_ta ? a.name_ta : a.name_en.replace(" Town", "")}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Direct line between selected pickup and destination when both are inside corridor */}
            {pickupPos && destPos && pickupPos.inBounds && destPos.inBounds && (
              <line x1={pickupPos.x} y1={pickupPos.y} x2={destPos.x} y2={destPos.y} stroke="#FF6B57" strokeWidth="2.5" strokeDasharray="5 5" />
            )}

            {/* Selected Pickup Pin */}
            {pickup && pickupPos && (
              <g>
                <circle cx={pickupPos.x} cy={pickupPos.y} r="11" fill="rgba(255,107,87,0.28)" />
                <circle cx={pickupPos.x} cy={pickupPos.y} r="6" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
                <text x={Math.min(width - 90, pickupPos.x + 10)} y={pickupPos.y - 6} fill="#FBF7EE" fontSize="11" fontWeight="700">
                  {lang === "ta" ? "பிக்கப்" : "Pickup"}: {pickup.label.slice(0, 22)}
                </text>
              </g>
            )}

            {/* Selected Destination Pin */}
            {destination && destPos && (
              <g>
                <circle cx={destPos.x} cy={destPos.y} r="11" fill="rgba(20,200,186,0.32)" />
                <circle cx={destPos.x} cy={destPos.y} r="6" fill="#14C8BA" stroke="#FBF7EE" strokeWidth="2" />
                <text x={Math.min(width - 95, destPos.x + 10)} y={destPos.y + 14} fill="#14C8BA" fontSize="11" fontWeight="700">
                  {lang === "ta" ? "சேருமிடம்" : "Drop"}: {destination.label.slice(0, 22)}
                </text>
              </g>
            )}
          </svg>
        </div>
      )}

      <div className="corridor-map-meta">
        {pickup ? (
          <span>
            <strong>{lang === "ta" ? "புறப்படும் இடம்" : "Pickup"}:</strong> {pickup.label} ({pickup.lat.toFixed(4)}, {pickup.lon.toFixed(4)})
          </span>
        ) : (
          <span className="muted-text">{lang === "ta" ? "பிக்கப் இடத்தைத் தேர்ந்தெடுக்கவும்" : "Select pickup location to preview coordinates"}</span>
        )}
        {destination ? (
          <span>
            <strong>{lang === "ta" ? "சேருமிடம்" : "Destination"}:</strong> {destination.label} ({destination.lat.toFixed(4)}, {destination.lon.toFixed(4)})
          </span>
        ) : (
          <span className="muted-text">{lang === "ta" ? "சேருமிடத்தைத் தேர்ந்தெடுக்கவும்" : "Select destination to preview coordinates"}</span>
        )}
      </div>
    </div>
  );
}
