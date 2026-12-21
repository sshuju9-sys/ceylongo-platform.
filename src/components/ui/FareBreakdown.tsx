import type { FareBreakdown as FareBreakdownData, ManualFareProvidedBreakdown } from "@/lib/fare";

export function formatLkr(value: number): string {
  return `LKR ${Math.round(value).toLocaleString("en-LK")}`;
}

export function FareBreakdownDetails({ breakdown }: { breakdown: FareBreakdownData }) {
  return (
    <dl className="fare-breakdown">
      <dt>Route distance</dt>
      <dd>{breakdown.distanceKm.toLocaleString("en-LK", { maximumFractionDigits: 3 })} km</dd>
      <dt>Base fare</dt>
      <dd>{formatLkr(breakdown.baseFare)}</dd>
      <dt>
        Distance ({breakdown.distanceKm.toLocaleString("en-LK", { maximumFractionDigits: 3 })} km × {formatLkr(breakdown.pricePerKm)})
      </dt>
      <dd>{formatLkr(breakdown.distanceCharge)}</dd>
      <dt>Additional charges</dt>
      <dd>{formatLkr(breakdown.additionalCharges)}</dd>
      {breakdown.minimumApplied && (
        <>
          <dt>Minimum fare applied</dt>
          <dd>{formatLkr(breakdown.minimumFare)}</dd>
        </>
      )}
      <dt className="fare-total-label">Estimated total</dt>
      <dd className="fare-total">{formatLkr(breakdown.finalFare)}</dd>
    </dl>
  );
}

export function ManualFareQuoteDetails({ breakdown }: { breakdown: ManualFareProvidedBreakdown }) {
  return (
    <dl className="fare-breakdown">
      <dt>Quote type</dt>
      <dd>Manual quotation</dd>
      <dt>Route distance</dt>
      <dd>
        {breakdown.distanceMeters === null
          ? "Unavailable"
          : `${(breakdown.distanceMeters / 1000).toLocaleString("en-LK", { maximumFractionDigits: 3 })} km`}
      </dd>
      <dt className="fare-total-label">Manual fare</dt>
      <dd className="fare-total">{formatLkr(breakdown.manualFare)}</dd>
    </dl>
  );
}
