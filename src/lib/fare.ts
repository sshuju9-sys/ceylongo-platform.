export interface FareSettings {
  base_fare: number;
  price_per_km: number;
  minimum_fare: number;
  additional_charges: number;
}

export interface FareBreakdown {
  status: "automatically_calculated";
  currency: "LKR";
  distanceMeters: number;
  distanceKm: number;
  baseFare: number;
  pricePerKm: number;
  distanceCharge: number;
  additionalCharges: number;
  subtotal: number;
  minimumFare: number;
  minimumApplied: boolean;
  finalFare: number;
}

export interface ManualFareRequiredBreakdown {
  status: "manual_quote_required";
  currency: "LKR";
  distanceMeters: number | null;
}

export interface ManualFareProvidedBreakdown {
  status: "manual_quote_provided";
  currency: "LKR";
  distanceMeters: number | null;
  manualFare: number;
}

export type ManualFareBreakdown = ManualFareRequiredBreakdown | ManualFareProvidedBreakdown;
export type FareSnapshot = FareBreakdown | ManualFareBreakdown;

export function calculateFare(distanceMeters: number, settings: FareSettings): FareBreakdown {
  if (!Number.isSafeInteger(distanceMeters) || distanceMeters <= 0 || distanceMeters > 1_000_000) {
    throw new RangeError("Route distance must be a positive number of metres.");
  }
  const amounts = [settings.base_fare, settings.price_per_km, settings.minimum_fare, settings.additional_charges];
  if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
    throw new RangeError("Fare settings must be finite, non-negative amounts.");
  }

  const distanceKm = distanceMeters / 1000;
  const distanceCharge = roundMoney(distanceKm * settings.price_per_km);
  const subtotal = roundMoney(settings.base_fare + distanceCharge + settings.additional_charges);
  const minimumApplied = subtotal < settings.minimum_fare;
  const finalFare = Math.round(Math.max(subtotal, settings.minimum_fare));

  return {
    status: "automatically_calculated",
    currency: "LKR",
    distanceMeters,
    distanceKm: Math.round(distanceKm * 1000) / 1000,
    baseFare: roundMoney(settings.base_fare),
    pricePerKm: roundMoney(settings.price_per_km),
    distanceCharge,
    additionalCharges: roundMoney(settings.additional_charges),
    subtotal,
    minimumFare: roundMoney(settings.minimum_fare),
    minimumApplied,
    finalFare,
  };
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
