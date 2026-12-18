"use client";

import { useState } from "react";
import { createBooking, type GuestBookingConfirmation } from "@/app/actions/booking";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { VehicleIllustration } from "@/components/ui/VehicleIllustration";
import { CorridorMap } from "@/components/maps/CorridorMap";
import { LocationPicker } from "./LocationPicker";
import { useActionForm } from "./useActionForm";
import { customerBookingTypes, formatDateTime, toPickupIso } from "@/lib/booking";
import type { Airport, CustomerBookingType, VehicleCategoryOption } from "@/lib/types";
import type { LocationSearchResult } from "@/lib/locations/provider";
import type { MapPoint } from "@/lib/maps/provider";
import { guestBookingSchema } from "@/lib/validation";

export interface BookingDefaults {
  booking_type: CustomerBookingType;
  pickup_query: string;
  destination_query: string;
  date: string;
  time: string;
  passengers: string;
  contact_name: string;
  contact_phone: string;
}

const COPY = {
  en: {
    tripType: "1. Choose your trip type",
    route: "2. Pickup & destination",
    when: "3. Date, time & passengers",
    vehicle: "4. Choose vehicle type",
    contact: "5. Your contact details (no account needed)",
    airportPickupLabel: "Pickup airport",
    airportDropLabel: "Destination airport",
    pickupVillageLabel: "Pickup town or village",
    destVillageLabel: "Destination town or village",
    searchHint: "Type village or town name (e.g. Kallady, Sainthamaruthu, Onthachchimadam)",
    dateLabel: "Travel date (Sri Lanka time)",
    timeLabel: "Travel time",
    flightLabel: "Flight number (optional)",
    passengersLabel: "Number of passengers",
    nameLabel: "Your name",
    phoneLabel: "Phone number (WhatsApp / Mobile)",
    notesLabel: "Special notes (optional)",
    submitBtn: "Submit booking request",
    submittingBtn: "Submitting request…",
    pendingNotice:
      "Note: Submitting a request does NOT automatically confirm a vehicle. Our dispatch team verifies driver and vehicle availability and confirms your booking.",
    verifiedFleet: "Verified fleet in category",
    onRequestFleet: "Availability verified on request",
    confirmedTitle: "Booking request submitted!",
    confirmedNote:
      "Your request is saved with status Pending Assignment. A vehicle is not confirmed yet — our team will verify availability and contact you shortly.",
    trackBtn: "Track this booking",
    bookAnother: "Book another trip",
  },
  ta: {
    tripType: "1. பயண வகையைத் தேர்ந்தெடுக்கவும்",
    route: "2. புறப்படும் இடம் & சேருமிடம்",
    when: "3. திகதி, நேரம் & பயணிகள்",
    vehicle: "4. வாகன வகையைத் தேர்ந்தெடுக்கவும்",
    contact: "5. உங்கள் தொடர்பு விவரம் (கணக்கு தேவையில்லை)",
    airportPickupLabel: "புறப்படும் விமான நிலையம்",
    airportDropLabel: "சேரும் விமான நிலையம்",
    pickupVillageLabel: "புறப்படும் ஊர் / நகரம்",
    destVillageLabel: "சேருமிடம் / ஊர்",
    searchHint: "ஊர் பெயரை தட்டச்சு செய்யவும் (உ-ம்: கல்லடி, சாய்ந்தமருது, ஒந்தாச்சிமடம்)",
    dateLabel: "பயணத் திகதி (இலங்கை நேரம்)",
    timeLabel: "பயண நேரம்",
    flightLabel: "விமான எண் (விருப்பமானது)",
    passengersLabel: "பயணிகளின் எண்ணிக்கை",
    nameLabel: "உங்கள் பெயர்",
    phoneLabel: "தொலைபேசி எண்",
    notesLabel: "விசேட குறிப்பு (விருப்பமானது)",
    submitBtn: "முன்பதிவு கோரிக்கையை அனுப்புக",
    submittingBtn: "அனுப்பப்படுகிறது…",
    pendingNotice:
      "குறிப்பு: கோரிக்கையை அனுப்புவதால் வாகனம் தானாக உறுதி செய்யப்படாது. எங்கள் குழு சாரதி மற்றும் வாகன இருப்பை சரிபார்த்து உறுதி செய்யும்.",
    verifiedFleet: "சரிபார்க்கப்பட்ட வாகனங்கள் உள்ளன",
    onRequestFleet: "கோரிக்கைக்குப் பின் இருப்பு சரிபார்க்கப்படும்",
    confirmedTitle: "முன்பதிவு கோரிக்கை சமர்ப்பிக்கப்பட்டது!",
    confirmedNote:
      "உங்கள் கோரிக்கை 'ஒதுக்கீட்டிற்காக காத்திருக்கிறது' நிலையில் பதிவு செய்யப்பட்டுள்ளது. வாகனம் இன்னும் உறுதி செய்யப்படவில்லை; எங்கள் குழு உங்களை விரைவில் தொடர்பு கொள்ளும்.",
    trackBtn: "முன்பதிவைக் கண்காணிக்கவும்",
    bookAnother: "மற்றொரு பயணம் முன்பதிவு செய்க",
  },
} as const;

export function BookingForm({
  categories,
  airports,
  defaults,
  minDate,
  minLeadHours,
}: {
  categories: VehicleCategoryOption[];
  airports: Airport[];
  defaults: BookingDefaults;
  minDate: string;
  minLeadHours: number;
}) {
  const { state, pending, onSubmit } = useActionForm<GuestBookingConfirmation>(createBooking);
  const [lang, setLang] = useState<"en" | "ta">("en");
  const t = COPY[lang];

  const defaultAirport = airports.find((a) => a.is_default) ?? airports[0] ?? null;

  const [bookingType, setBookingType] = useState<CustomerBookingType>(defaults.booking_type);
  const [airportId, setAirportId] = useState<string>(defaultAirport?.id ?? "");
  const [pickupLocation, setPickupLocation] = useState<LocationSearchResult | null>(null);
  const [destLocation, setDestLocation] = useState<LocationSearchResult | null>(null);
  const [passengers, setPassengers] = useState<number>(Number.parseInt(defaults.passengers, 10) || 2);
  const [categoryId, setCategoryId] = useState<string>("");
  const [clientErrors, setClientErrors] = useState<Record<string, string[]>>({});
  const [date, setDate] = useState(defaults.date || minDate);
  const [time, setTime] = useState(defaults.time);
  const [contactName, setContactName] = useState(defaults.contact_name);
  const [contactPhone, setContactPhone] = useState(defaults.contact_phone);

  const selectedAirport = airports.find((a) => a.id === airportId) ?? defaultAirport;
  const errors = (key: string): string[] | undefined => clientErrors[key] ?? state.fieldErrors?.[key];

  // Confirmation card after successful guest submission
  if (state.ok && state.data) {
    const conf = state.data;
    return (
      <div className="panel booking-confirmed" role="status">
        <div className="lang-bar">
          <button type="button" className={`lang-btn ${lang === "en" ? "active" : ""}`} onClick={() => setLang("en")}>
            English
          </button>
          <button type="button" className={`lang-btn ${lang === "ta" ? "active" : ""}`} onClick={() => setLang("ta")}>
            தமிழ்
          </button>
        </div>

        <Alert tone="info">
          <strong>{t.confirmedTitle}</strong> {t.confirmedNote}
        </Alert>

        <div className="review">
          <dl>
            <dt>{lang === "ta" ? "குறிப்பு எண்" : "Booking Reference"}</dt>
            <dd>
              <strong>{conf.reference}</strong>
            </dd>
            <dt>{lang === "ta" ? "நிலை" : "Status"}</dt>
            <dd>
              <span className="badge badge-warn">
                {lang === "ta" ? "ஒதுக்கீட்டிற்காக காத்திருக்கிறது (Pending assignment)" : "Pending assignment (not yet confirmed)"}
              </span>
            </dd>
            <dt>{lang === "ta" ? "புறப்படும் இடம்" : "Pickup"}</dt>
            <dd>{conf.pickup_location}</dd>
            <dt>{lang === "ta" ? "சேருமிடம்" : "Destination"}</dt>
            <dd>{conf.destination}</dd>
            <dt>{lang === "ta" ? "பயண நேரம்" : "Travel time"}</dt>
            <dd>{formatDateTime(conf.pickup_at)} (Sri Lanka time)</dd>
            <dt>{lang === "ta" ? "வாகனம்" : "Vehicle type"}</dt>
            <dd>{conf.vehicle_category_name}</dd>
            <dt>{lang === "ta" ? "பயணிகள்" : "Passengers"}</dt>
            <dd>{conf.passengers}</dd>
          </dl>
        </div>

        <div className="btn-row">
          <a href={`/track?ref=${encodeURIComponent(conf.reference)}`} className="btn btn-coral">
            {t.trackBtn}
          </a>
          <a href="/book" className="btn btn-outline">
            {t.bookAnother}
          </a>
        </div>
      </div>
    );
  }

  // Derive map pins from verified coordinates
  let mapPickup: MapPoint | null = null;
  let mapDest: MapPoint | null = null;
  if (bookingType === "airport_pickup") {
    if (selectedAirport) mapPickup = { label: selectedAirport.name_en, lat: selectedAirport.latitude, lon: selectedAirport.longitude, kind: "airport" };
    if (destLocation) mapDest = { label: destLocation.name_en, labelTa: destLocation.name_ta, lat: destLocation.latitude, lon: destLocation.longitude, kind: "destination" };
  } else if (bookingType === "airport_drop") {
    if (pickupLocation) mapPickup = { label: pickupLocation.name_en, labelTa: pickupLocation.name_ta, lat: pickupLocation.latitude, lon: pickupLocation.longitude, kind: "pickup" };
    if (selectedAirport) mapDest = { label: selectedAirport.name_en, lat: selectedAirport.latitude, lon: selectedAirport.longitude, kind: "airport" };
  } else {
    if (pickupLocation) mapPickup = { label: pickupLocation.name_en, labelTa: pickupLocation.name_ta, lat: pickupLocation.latitude, lon: pickupLocation.longitude, kind: "pickup" };
    if (destLocation) mapDest = { label: destLocation.name_en, labelTa: destLocation.name_ta, lat: destLocation.latitude, lon: destLocation.longitude, kind: "destination" };
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw: Record<string, string> = {};
    fd.forEach((v, k) => {
      if (typeof v === "string") raw[k] = v;
    });

    const found: Record<string, string[]> = {};
    const parsed = guestBookingSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        (found[key] ??= []).push(issue.message);
      }
    }
    if (!found.date && !found.time && date && time) {
      const when = new Date(toPickupIso(date, time)).getTime();
      if (when < Date.now() + minLeadHours * 3_600_000) {
        found.time = [
          lang === "ta"
            ? `குறைந்தது ${minLeadHours} மணி நேரத்திற்கு முன்பாக முன்பதிவு செய்ய வேண்டும்`
            : `Pickup must be at least ${minLeadHours} hours from now`,
        ];
      }
    }
    const chosenCat = categories.find((c) => c.id === categoryId);
    if (chosenCat && passengers > chosenCat.max_passengers) {
      found.passengers = [`${chosenCat.name} holds up to ${chosenCat.max_passengers} passengers`];
    }

    setClientErrors(found);
    if (Object.keys(found).length > 0) {
      window.scrollTo({ top: 180, behavior: "smooth" });
      return;
    }
    onSubmit(e);
  }

  function changeBookingType(nextType: CustomerBookingType) {
    setBookingType(nextType);
    setClientErrors({});
    if (nextType === "airport_pickup") {
      setPickupLocation(null);
    } else if (nextType === "airport_drop") {
      setDestLocation(null);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="booking-form">
      {/* Honeypot anti-spam field */}
      <div style={{ position: "absolute", left: "-9999px", opacity: 0 }} aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {/* Language toggle */}
      <div className="booking-top-bar">
        <span className="muted-text">
          {lang === "ta" ? "மொழி / Language" : "Language / மொழி"}
        </span>
        <div className="lang-bar">
          <button type="button" className={`lang-btn ${lang === "en" ? "active" : ""}`} onClick={() => setLang("en")}>
            English
          </button>
          <button type="button" className={`lang-btn ${lang === "ta" ? "active" : ""}`} onClick={() => setLang("ta")}>
            தமிழ்
          </button>
        </div>
      </div>

      {state.error && <Alert tone="error">{state.error}</Alert>}

      {/* 1. Booking Type (Large buttons with clear icons) */}
      <fieldset className="step-panel">
        <legend>{t.tripType}</legend>
        <input type="hidden" name="booking_type" value={bookingType} />
        <div className="type-card-grid" role="radiogroup" aria-label="Booking type">
          {customerBookingTypes.map((bt) => {
            const active = bookingType === bt.value;
            return (
              <button
                key={bt.value}
                type="button"
                role="radio"
                aria-checked={active}
                className={`type-card ${active ? "selected" : ""}`}
                onClick={() => changeBookingType(bt.value)}
              >
                <span className="type-icon" aria-hidden="true">
                  {bt.value === "airport_pickup" ? "🛬" : bt.value === "airport_drop" ? "🛫" : "🚕"}
                </span>
                <strong>{lang === "ta" ? bt.labelTa : bt.label}</strong>
                <small>{lang === "ta" ? bt.subtitleTa : bt.subtitle}</small>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* 2. Route & Verified Location Search + Map */}
      <fieldset className="step-panel">
        <legend>{t.route}</legend>
        <div className="booking-route-layout">
          <div className="form-stack">
            {bookingType === "airport_pickup" && (
              <>
                <Field label={t.airportPickupLabel} name="airport_id" errors={errors("airport_id")}>
                  <select id="airport_id" name="airport_id" value={airportId} onChange={(e) => setAirportId(e.target.value)}>
                    {airports.map((a) => (
                      <option key={a.id} value={a.id}>
                        {lang === "ta" && a.name_ta ? a.name_ta : a.name_en} ({a.city})
                      </option>
                    ))}
                  </select>
                </Field>
                <LocationPicker
                  name="destination_location_id"
                  label={t.destVillageLabel}
                  placeholder={t.searchHint}
                  value={destLocation}
                  onSelect={setDestLocation}
                  initialQuery={defaults.destination_query}
                  errors={errors("destination_location_id")}
                  lang={lang}
                />
              </>
            )}

            {bookingType === "airport_drop" && (
              <>
                <LocationPicker
                  name="pickup_location_id"
                  label={t.pickupVillageLabel}
                  placeholder={t.searchHint}
                  value={pickupLocation}
                  onSelect={setPickupLocation}
                  initialQuery={defaults.pickup_query}
                  errors={errors("pickup_location_id")}
                  lang={lang}
                />
                <Field label={t.airportDropLabel} name="airport_id" errors={errors("airport_id")}>
                  <select id="airport_id" name="airport_id" value={airportId} onChange={(e) => setAirportId(e.target.value)}>
                    {airports.map((a) => (
                      <option key={a.id} value={a.id}>
                        {lang === "ta" && a.name_ta ? a.name_ta : a.name_en} ({a.city})
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}

            {bookingType === "local" && (
              <>
                <LocationPicker
                  name="pickup_location_id"
                  label={t.pickupVillageLabel}
                  placeholder={t.searchHint}
                  value={pickupLocation}
                  onSelect={setPickupLocation}
                  initialQuery={defaults.pickup_query}
                  errors={errors("pickup_location_id")}
                  lang={lang}
                  excludeId={destLocation?.id ?? null}
                />
                <LocationPicker
                  name="destination_location_id"
                  label={t.destVillageLabel}
                  placeholder={t.searchHint}
                  value={destLocation}
                  onSelect={setDestLocation}
                  initialQuery={defaults.destination_query}
                  errors={errors("destination_location_id")}
                  lang={lang}
                  excludeId={pickupLocation?.id ?? null}
                />
              </>
            )}

            {bookingType !== "local" && (
              <Field label={t.flightLabel} name="flight_number" errors={errors("flight_number")}>
                <input id="flight_number" name="flight_number" maxLength={20} placeholder="e.g. UL 504" />
              </Field>
            )}
          </div>

          <CorridorMap pickup={mapPickup} destination={mapDest} lang={lang} />
        </div>
      </fieldset>

      {/* 3. Date, Time & Passengers */}
      <fieldset className="step-panel">
        <legend>{t.when}</legend>
        <div className="grid-2">
          <Field label={t.dateLabel} name="date" errors={errors("date")}>
            <input id="date" name="date" type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label={t.timeLabel} name="time" errors={errors("time")}>
            <input id="time" name="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          </Field>
          <Field label={t.passengersLabel} name="passengers" errors={errors("passengers")}>
            <div className="pax-stepper">
              <button
                type="button"
                className="pax-btn"
                aria-label="Decrease passengers"
                onClick={() => setPassengers((p) => Math.max(1, p - 1))}
              >
                −
              </button>
              <input
                id="passengers"
                name="passengers"
                type="number"
                min={1}
                max={40}
                value={passengers}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(40, Number.parseInt(e.target.value, 10) || 1));
                  setPassengers(n);
                  const chosen = categories.find((c) => c.id === categoryId);
                  if (chosen && n > chosen.max_passengers) setCategoryId("");
                }}
                required
              />
              <button
                type="button"
                className="pax-btn"
                aria-label="Increase passengers"
                onClick={() => {
                  const n = Math.min(40, passengers + 1);
                  setPassengers(n);
                  const chosen = categories.find((c) => c.id === categoryId);
                  if (chosen && n > chosen.max_passengers) setCategoryId("");
                }}
              >
                +
              </button>
            </div>
          </Field>
        </div>
      </fieldset>

      {/* 4. Vehicle Category */}
      <fieldset className="step-panel">
        <legend>{t.vehicle}</legend>
        <div className="cat-grid" role="radiogroup" aria-label="Vehicle category">
          {categories.map((c) => {
            const tooSmall = passengers > c.max_passengers;
            const hasVerified = c.verified_vehicle_count > 0;
            return (
              <label key={c.id} className={`cat-card ${categoryId === c.id ? "selected" : ""} ${tooSmall ? "disabled" : ""}`}>
                <input
                  type="radio"
                  name="vehicle_category_id"
                  value={c.id}
                  checked={categoryId === c.id}
                  disabled={tooSmall}
                  onChange={() => setCategoryId(c.id)}
                />
                <VehicleIllustration slug={c.slug} name={c.name} />
                <strong>{c.name}</strong>
                <span>{c.description}</span>
                <small>
                  {lang === "ta" ? `அதிகபட்சம் ${c.max_passengers} பேர்` : `Up to ${c.max_passengers} passengers`} · {c.luggage_capacity}
                </small>
                <span className={`veh-avail ${hasVerified ? "verified" : "unverified"}`}>
                  {hasVerified ? `${t.verifiedFleet} (${c.verified_vehicle_count})` : t.onRequestFleet}
                </span>
                {tooSmall && <small className="cat-warn">Too small for {passengers} passengers</small>}
              </label>
            );
          })}
        </div>
        {errors("vehicle_category_id") && (
          <p className="field-error" role="alert">
            {errors("vehicle_category_id")![0]}
          </p>
        )}
      </fieldset>

      {/* 5. Contact Details (No login required) */}
      <fieldset className="step-panel">
        <legend>{t.contact}</legend>
        <div className="grid-2">
          <Field label={t.nameLabel} name="contact_name" errors={errors("contact_name")}>
            <input
              id="contact_name"
              name="contact_name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              autoComplete="name"
              placeholder={lang === "ta" ? "உ-ம்: கமல் / Ahamed" : "e.g. Mohamed / Kavitha"}
              required
            />
          </Field>
          <Field label={t.phoneLabel} name="contact_phone" errors={errors("contact_phone")}>
            <input
              id="contact_phone"
              name="contact_phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              autoComplete="tel"
              placeholder="077 123 4567"
              required
            />
          </Field>
          <Field label={t.notesLabel} name="special_instructions" errors={errors("special_instructions")} className="span-2">
            <textarea id="special_instructions" name="special_instructions" rows={2} maxLength={1000} />
          </Field>
        </div>
      </fieldset>

      <Alert tone="info">{t.pendingNotice}</Alert>

      <div className="btn-row form-actions">
        <SubmitButton pending={pending} pendingText={t.submittingBtn} className="btn btn-coral btn-lg">
          {t.submitBtn}
        </SubmitButton>
      </div>
    </form>
  );
}
