"use client";

import { setDriverAvailability, respondToDriverOffer } from "@/app/actions/driver";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";

export interface DriverVehicleOption {
  id: string;
  registration_number: string;
  make_model: string;
  seat_capacity: number;
  vehicle_categories: { name: string } | null;
}

export function DriverAvailabilityForm({
  isOnline,
  currentVehicleId,
  vehicles,
}: {
  isOnline: boolean;
  currentVehicleId: string | null;
  vehicles: DriverVehicleOption[];
}) {
  const { state, pending, onSubmit } = useActionForm(setDriverAvailability);

  if (vehicles.length === 0) {
    return <Alert tone="warn">No verified, active vehicle is available to this driver account. Contact an administrator.</Alert>;
  }

  return (
    <form onSubmit={onSubmit} className="driver-control-row">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <label className="field">
        <span>Vehicle for offers</span>
        <select name="vehicle_id" defaultValue={currentVehicleId ?? vehicles[0].id} required>
          {vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {vehicle.registration_number} · {vehicle.make_model} ({vehicle.seat_capacity} seats, {vehicle.vehicle_categories?.name ?? "vehicle"})
            </option>
          ))}
        </select>
      </label>
      <input type="hidden" name="is_online" value={isOnline ? "false" : "true"} />
      <SubmitButton
        pending={pending}
        pendingText="Updating…"
        className={isOnline ? "btn btn-outline-danger" : "btn btn-teal"}
      >
        {isOnline ? "Go offline" : "Go online"}
      </SubmitButton>
    </form>
  );
}

export function DriverOfferResponseForm({ offerId }: { offerId: string }) {
  const { state, pending, onSubmit } = useActionForm(respondToDriverOffer);

  return (
    <form onSubmit={onSubmit} className="form-stack">
      <input type="hidden" name="offer_id" value={offerId} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <label className="field">
        <span>Optional rejection reason</span>
        <input name="reason" maxLength={500} />
      </label>
      <div className="btn-row">
        <button type="submit" name="decision" value="accept" className="btn btn-teal" disabled={pending}>
          {pending ? "Responding…" : "Accept trip"}
        </button>
        <button type="submit" name="decision" value="reject" className="btn btn-outline-danger" disabled={pending}>
          {pending ? "Responding…" : "Reject offer"}
        </button>
      </div>
    </form>
  );
}
