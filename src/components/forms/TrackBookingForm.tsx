"use client";

import { useState } from "react";
import { trackBookingAction } from "@/app/actions/tracking";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Tracking } from "@/components/ui/Tracking";
import { useActionForm } from "./useActionForm";
import { bookingTypeLabels, bookingTypeLabelsTa, COLOMBO_TZ } from "@/lib/booking";
import type { TrackBookingResult } from "@/lib/types";

export function TrackBookingForm({ initialRef = "" }: { initialRef?: string }) {
  const { state, pending, onSubmit } = useActionForm<TrackBookingResult>(trackBookingAction);
  const [lang, setLang] = useState<"en" | "ta">("en");
  const [reference, setReference] = useState(initialRef);
  const [phone, setPhone] = useState("");
  const fe = state.fieldErrors ?? {};

  const booking = state.ok ? state.data : undefined;

  return (
    <div className="form-stack">
      <div className="panel narrow-panel" style={{ maxWidth: 640, width: "100%", marginInline: "auto" }}>
        <div className="booking-top-bar">
          <strong>{lang === "ta" ? "முன்பதிவு விவரம் பார்க்க" : "Check booking status"}</strong>
          <div className="lang-bar">
            <button type="button" className={`lang-btn ${lang === "en" ? "active" : ""}`} onClick={() => setLang("en")}>
              English
            </button>
            <button type="button" className={`lang-btn ${lang === "ta" ? "active" : ""}`} onClick={() => setLang("ta")}>
              தமிழ்
            </button>
          </div>
        </div>

        <form onSubmit={onSubmit} className="form-stack" noValidate>
          {/* Honeypot */}
          <div style={{ position: "absolute", left: "-9999px", opacity: 0 }} aria-hidden="true">
            <input name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
          </div>

          {state.error && <Alert tone="error">{state.error}</Alert>}

          <Field label={lang === "ta" ? "முன்பதிவு குறிப்பு எண்" : "Booking Reference"} name="reference" errors={fe.reference}>
            <input
              id="reference"
              name="reference"
              value={reference}
              onChange={(e) => setReference(e.target.value.toUpperCase())}
              placeholder="e.g. CG-001001"
              required
            />
          </Field>

          <Field
            label={lang === "ta" ? "முன்பதிவு செய்த தொலைபேசி எண்" : "Phone Number Used for Booking"}
            name="phone"
            errors={fe.phone}
            hint={lang === "ta" ? "பாதுகாப்புக்காக உங்கள் தொலைபேசி எண் சரிபார்க்கப்படும்" : "Verified against your booking contact number"}
          >
            <input
              id="phone"
              name="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="077 123 4567"
              required
            />
          </Field>

          <SubmitButton pending={pending} pendingText={lang === "ta" ? "தேடுகிறது…" : "Checking…"} className="btn btn-coral">
            {lang === "ta" ? "நிலை காண்க" : "Track booking"}
          </SubmitButton>
        </form>
      </div>

      {booking && (
        <section className="panel" style={{ maxWidth: 760, width: "100%", marginInline: "auto" }} aria-live="polite">
          <div className="panel-head">
            <div>
              <h2>{booking.reference}</h2>
              <p className="muted-text">
                {lang === "ta" ? bookingTypeLabelsTa[booking.booking_type] : bookingTypeLabels[booking.booking_type]}
              </p>
            </div>
            <StatusBadge status={booking.status} />
          </div>

          <Tracking status={booking.status} cancelledReason={booking.cancelled_reason} lang={lang} />

          <dl className="detail-grid">
            <dt>{lang === "ta" ? "குறிப்பு எண்" : "Reference"}</dt>
            <dd>
              <strong>{booking.reference}</strong>
            </dd>
            <dt>{lang === "ta" ? "புறப்படும் இடம்" : "Pickup"}</dt>
            <dd>{booking.pickup_location}</dd>
            <dt>{lang === "ta" ? "சேருமிடம்" : "Destination"}</dt>
            <dd>{booking.destination}</dd>
            <dt>{lang === "ta" ? "பயணத் திகதி" : "Travel date"}</dt>
            <dd>
              {new Intl.DateTimeFormat("en-LK", { dateStyle: "full", timeZone: COLOMBO_TZ }).format(new Date(booking.pickup_at))}
            </dd>
            <dt>{lang === "ta" ? "பயண நேரம்" : "Travel time"}</dt>
            <dd>
              {new Intl.DateTimeFormat("en-LK", { timeStyle: "short", timeZone: COLOMBO_TZ }).format(new Date(booking.pickup_at))} (Sri Lanka time)
            </dd>
            <dt>{lang === "ta" ? "வாகனம்" : "Vehicle type"}</dt>
            <dd>{booking.vehicle_category_name ?? "—"}</dd>
            <dt>{lang === "ta" ? "பயணிகள்" : "Passengers"}</dt>
            <dd>{booking.passengers}</dd>
          </dl>

          {booking.status === "pending_assignment" && (
            <Alert tone="warn">
              {lang === "ta"
                ? "உங்கள் கோரிக்கை பெறப்பட்டது. சாரதி மற்றும் வாகனம் உறுதிப்படுத்தப்பட்டவுடன் நிலை புதுப்பிக்கப்படும்."
                : "Your request is pending assignment. A vehicle is not confirmed until our dispatch team verifies availability and assigns one."}
            </Alert>
          )}
        </section>
      )}
    </div>
  );
}
