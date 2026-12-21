"use client";

import { useState } from "react";
import { cancelBooking } from "@/app/actions/booking";
import { markNotificationsRead } from "@/app/actions/profile";
import { assignBooking, setBookingStatus, setCustomerStatus, setManualBookingQuote } from "@/app/actions/admin";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";

export function CancelBookingForm({ bookingId, allowed, hint }: { bookingId: string; allowed: boolean; hint: string }) {
  const { state, pending, onSubmit } = useActionForm(cancelBooking);
  const [open, setOpen] = useState(false);
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <div className="cancel-box">
      <p className="muted-text">{hint}</p>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {!open ? (
        <button type="button" className="btn btn-outline-danger" disabled={!allowed} onClick={() => setOpen(true)}>
          Cancel booking
        </button>
      ) : (
        <form onSubmit={onSubmit} className="form-stack">
          <input type="hidden" name="booking_id" value={bookingId} />
          <div className="field">
            <label htmlFor="reason">Reason (optional)</label>
            <textarea id="reason" name="reason" rows={2} maxLength={500} />
          </div>
          <div className="btn-row">
            <SubmitButton pending={pending} pendingText="Cancelling…" className="btn btn-danger">
              Confirm cancellation
            </SubmitButton>
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)} disabled={pending}>
              Keep booking
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function MarkReadButton() {
  const { state, pending, onSubmit } = useActionForm(markNotificationsRead);
  return (
    <form onSubmit={onSubmit}>
      <SubmitButton pending={pending} pendingText="Updating…" className="btn btn-link">
        Mark all as read
      </SubmitButton>
      {state.error && <span className="field-error">{state.error}</span>}
    </form>
  );
}

export interface VerifiedDriverOption {
  id: string;
  full_name: string;
  phone: string;
  home_area: string;
  busyRef: string | null;
}

export interface VerifiedVehicleOption {
  id: string;
  registration_number: string;
  make_model: string;
  seat_capacity: number;
  assigned_driver_id: string | null;
  category_name: string;
  busyRef: string | null;
}

export function AdminAssignBookingForm({
  bookingId,
  passengers,
  currentDriverId,
  currentVehicleId,
  currentStatus,
  drivers,
  vehicles,
}: {
  bookingId: string;
  passengers: number;
  currentDriverId?: string | null;
  currentVehicleId?: string | null;
  currentStatus: string;
  drivers: VerifiedDriverOption[];
  vehicles: VerifiedVehicleOption[];
}) {
  const { state, pending, onSubmit } = useActionForm(assignBooking);
  const [driverId, setDriverId] = useState(currentDriverId ?? "");
  const [vehicleId, setVehicleId] = useState(currentVehicleId ?? "");

  const isClosedStatus = ["completed", "cancelled", "rejected", "in_progress", "driver_confirmed"].includes(currentStatus);
  if (isClosedStatus) {
    return <p className="muted-text">Driver offers are locked for {currentStatus} trips.</p>;
  }

  return (
    <form onSubmit={onSubmit} className="form-stack">
      <input type="hidden" name="booking_id" value={bookingId} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}

      {drivers.length === 0 || vehicles.length === 0 ? (
        <Alert tone="warn">
          No verified {drivers.length === 0 ? "drivers" : "vehicles"} found. Add and verify drivers &amp; vehicles in{" "}
          <a href="/admin/fleet" style={{ textDecoration: "underline", fontWeight: 700 }}>
            Fleet &amp; Settings
          </a>{" "}
          before confirming this booking.
        </Alert>
      ) : (
        <>
          <div className="grid-2">
            <Field label="Verified driver" name="driver_id" errors={state.fieldErrors?.driver_id}>
              <select id="driver_id" name="driver_id" value={driverId} onChange={(e) => setDriverId(e.target.value)} required>
                <option value="">Select verified driver…</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id} disabled={!!d.busyRef}>
                    {d.full_name} ({d.phone}){d.home_area ? ` · ${d.home_area}` : ""}
                    {d.busyRef ? ` — Conflict: ${d.busyRef}` : ""}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={`Verified vehicle (${passengers}+ seats)`} name="vehicle_id" errors={state.fieldErrors?.vehicle_id}>
              <select
                id="vehicle_id"
                name="vehicle_id"
                value={vehicleId}
                onChange={(e) => {
                  const vid = e.target.value;
                  setVehicleId(vid);
                  const veh = vehicles.find((v) => v.id === vid);
                  if (veh?.assigned_driver_id && !driverId) {
                    const drv = drivers.find((d) => d.id === veh.assigned_driver_id);
                    if (drv && !drv.busyRef) setDriverId(drv.id);
                  }
                }}
                required
              >
                <option value="">Select verified vehicle…</option>
                {vehicles.map((v) => {
                  const tooSmall = v.seat_capacity < passengers;
                  return (
                    <option key={v.id} value={v.id} disabled={tooSmall || !!v.busyRef}>
                      {v.registration_number} · {v.make_model} ({v.seat_capacity} seats · {v.category_name})
                      {tooSmall ? " — Too small" : v.busyRef ? ` — Conflict: ${v.busyRef}` : ""}
                    </option>
                  );
                })}
              </select>
            </Field>
          </div>

          <Field label="Assignment note (optional)" name="note">
            <input id="assign_note" name="note" maxLength={500} placeholder="Optional dispatch note" />
          </Field>

          <SubmitButton pending={pending} pendingText="Sending offer…" className="btn btn-teal">
            Send offer to selected driver
          </SubmitButton>
        </>
      )}
    </form>
  );
}

const statusActions = [
  { status: "awaiting_driver", label: "Mark awaiting driver", cls: "btn btn-outline" },
  { status: "in_progress", label: "Mark trip started", cls: "btn btn-teal" },
  { status: "completed", label: "Mark completed", cls: "btn btn-dark" },
  { status: "rejected", label: "Decline / Reject", cls: "btn btn-outline-danger" },
  { status: "cancelled", label: "Cancel booking", cls: "btn btn-outline-danger" },
] as const;

export function AdminBookingStatusForm({ bookingId, current }: { bookingId: string; current: string }) {
  const { state, pending, onSubmit } = useActionForm(setBookingStatus);
  const allowed = statusActions.filter((a) => {
    if (current === "pending_assignment" || current === "submitted") {
      return a.status === "awaiting_driver" || a.status === "rejected" || a.status === "cancelled";
    }
    if (current === "awaiting_driver") {
      return a.status === "rejected" || a.status === "cancelled";
    }
    if (current === "driver_assigned") {
      return a.status === "awaiting_driver" || a.status === "cancelled";
    }
    if (current === "driver_confirmed") {
      return a.status === "in_progress" || a.status === "cancelled";
    }
    if (current === "in_progress") {
      return a.status === "completed";
    }
    return false;
  });

  if (allowed.length === 0) {
    return <p className="muted-text">No further status changes apply to this booking.</p>;
  }
  return (
    <form onSubmit={onSubmit} className="form-stack">
      <input type="hidden" name="booking_id" value={bookingId} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="field">
        <label htmlFor="status_note">Status note (recorded in history; used as reason if cancelled/declined)</label>
        <textarea id="status_note" name="note" rows={2} maxLength={500} />
      </div>
      <div className="btn-row">
        {allowed.map((a) => (
          <button key={a.status} type="submit" name="status" value={a.status} className={a.cls} disabled={pending}>
            {a.label}
          </button>
        ))}
      </div>
    </form>
  );
}

export function CustomerStatusButton({ userId, status }: { userId: string; status: "active" | "suspended" }) {
  const { state, pending, onSubmit } = useActionForm(setCustomerStatus);
  const target = status === "active" ? "suspended" : "active";
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="status" value={target} />
      <SubmitButton pending={pending} pendingText="Saving…" className={target === "suspended" ? "btn btn-outline-danger btn-sm" : "btn btn-teal btn-sm"}>
        {target === "suspended" ? "Suspend" : "Reactivate"}
      </SubmitButton>
      {state.error && <span className="field-error">{state.error}</span>}
    </form>
  );
}

export function AdminManualFareForm({
  bookingId,
  estimatedFare,
}: {
  bookingId: string;
  estimatedFare: number | null;
}) {
  const { state, pending, onSubmit } = useActionForm(setManualBookingQuote);
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;

  return (
    <form onSubmit={onSubmit} className="form-stack">
      <input type="hidden" name="booking_id" value={bookingId} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <p className="muted-text">Enter a one-time manual LKR quotation. Once saved, this quote is stored in the booking snapshot.</p>
      <Field label="Manual fare (LKR)" name="estimated_fare" errors={state.fieldErrors?.estimated_fare}>
        <input
          id={`manual-fare-${bookingId}`}
          name="estimated_fare"
          type="number"
          min="0"
          max="9999999999.99"
          step="0.01"
          defaultValue={estimatedFare ?? ""}
          required
        />
      </Field>
      <SubmitButton pending={pending} pendingText="Saving quotation…" className="btn btn-teal">
        Save manual quotation
      </SubmitButton>
    </form>
  );
}
