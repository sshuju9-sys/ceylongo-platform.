"use client";

import {
  saveAirport,
  saveDriver,
  saveVehicle,
  saveVehicleCategory,
  toggleAirportActive,
  toggleDriverFlags,
  toggleVehicleFlags,
} from "@/app/actions/admin";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";
import type { Airport, Driver, VehicleCategory } from "@/lib/types";

export function AddAirportForm() {
  const { state, pending, onSubmit } = useActionForm(saveAirport);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="grid-2">
        <Field label="Airport Code" name="code" errors={fe.code}>
          <input id="ap_code" name="code" placeholder="CMB" required />
        </Field>
        <Field label="City" name="city" errors={fe.city}>
          <input id="ap_city" name="city" placeholder="Katunayake" required />
        </Field>
        <Field label="Airport Name (English)" name="name_en" errors={fe.name_en}>
          <input id="ap_name_en" name="name_en" placeholder="Bandaranaike International Airport (CMB)" required />
        </Field>
        <Field label="Airport Name (Tamil)" name="name_ta" errors={fe.name_ta}>
          <input id="ap_name_ta" name="name_ta" placeholder="Optional Tamil name" />
        </Field>
        <Field label="Latitude" name="latitude" errors={fe.latitude}>
          <input id="ap_lat" name="latitude" type="number" step="0.000001" required />
        </Field>
        <Field label="Longitude" name="longitude" errors={fe.longitude}>
          <input id="ap_lon" name="longitude" type="number" step="0.000001" required />
        </Field>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".9rem" }}>
        <input type="checkbox" name="is_default" value="true" /> Set as default airport
      </label>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Save airport
      </SubmitButton>
    </form>
  );
}

export function AirportToggle({ airport }: { airport: Airport }) {
  const { state, pending, onSubmit } = useActionForm(toggleAirportActive);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={airport.id} />
      <input type="hidden" name="is_active" value={airport.is_active ? "false" : "true"} />
      <SubmitButton pending={pending} pendingText="…" className={airport.is_active ? "btn btn-outline-danger btn-sm" : "btn btn-teal btn-sm"}>
        {airport.is_active ? "Deactivate" : "Activate"}
      </SubmitButton>
      {state.error && <span className="field-error">{state.error}</span>}
    </form>
  );
}

export function AddVehicleCategoryForm() {
  const { state, pending, onSubmit } = useActionForm(saveVehicleCategory);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="grid-2">
        <Field label="Category Name" name="name" errors={fe.name}>
          <input id="cat_name" name="name" placeholder="e.g. Mini Van" required />
        </Field>
        <Field label="Slug" name="slug" errors={fe.slug}>
          <input id="cat_slug" name="slug" placeholder="e.g. mini-vans" required />
        </Field>
        <Field label="Max Passengers" name="max_passengers" errors={fe.max_passengers}>
          <input id="cat_max" name="max_passengers" type="number" min={1} max={60} defaultValue={4} required />
        </Field>
        <Field label="Luggage Capacity" name="luggage_capacity" errors={fe.luggage_capacity}>
          <input id="cat_lug" name="luggage_capacity" placeholder="e.g. 4 suitcases" />
        </Field>
        <Field label="Description" name="description" errors={fe.description} className="span-2">
          <input id="cat_desc" name="description" placeholder="Short description for customers" />
        </Field>
      </div>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Add vehicle category
      </SubmitButton>
    </form>
  );
}

export function AddDriverForm() {
  const { state, pending, onSubmit } = useActionForm(saveDriver);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="grid-2">
        <Field label="Driver Full Name" name="full_name" errors={fe.full_name}>
          <input id="drv_name" name="full_name" required />
        </Field>
        <Field label="Phone" name="phone" errors={fe.phone}>
          <input id="drv_phone" name="phone" type="tel" placeholder="077 123 4567" required />
        </Field>
        <Field label="License Number" name="license_number" errors={fe.license_number}>
          <input id="drv_lic" name="license_number" placeholder="Optional" />
        </Field>
        <Field label="Home Area" name="home_area" errors={fe.home_area}>
          <input id="drv_area" name="home_area" placeholder="e.g. Kalmunai, Batticaloa" />
        </Field>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".9rem" }}>
        <input type="checkbox" name="is_verified" value="true" /> Mark driver documents as verified
      </label>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Add partner driver
      </SubmitButton>
    </form>
  );
}

export function DriverFlagButton({ id, field, current, labelOn, labelOff }: { id: string; field: "is_verified" | "is_active"; current: boolean; labelOn: string; labelOff: string }) {
  const { state, pending, onSubmit } = useActionForm(toggleDriverFlags);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={current ? "false" : "true"} />
      <SubmitButton pending={pending} pendingText="…" className={current ? "btn btn-outline btn-sm" : "btn btn-teal btn-sm"}>
        {current ? labelOff : labelOn}
      </SubmitButton>
      {state.error && <span className="field-error">{state.error}</span>}
    </form>
  );
}

export function AddVehicleForm({ categories, drivers }: { categories: VehicleCategory[]; drivers: Driver[] }) {
  const { state, pending, onSubmit } = useActionForm(saveVehicle);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <div className="grid-2">
        <Field label="Category" name="vehicle_category_id" errors={fe.vehicle_category_id}>
          <select id="veh_cat" name="vehicle_category_id" required>
            <option value="">Select category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (max {c.max_passengers})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Registration Number" name="registration_number" errors={fe.registration_number}>
          <input id="veh_reg" name="registration_number" placeholder="e.g. EP CAB-1234" required />
        </Field>
        <Field label="Make & Model" name="make_model" errors={fe.make_model}>
          <input id="veh_model" name="make_model" placeholder="e.g. Toyota Prius / KDH" required />
        </Field>
        <Field label="Seat Capacity" name="seat_capacity" errors={fe.seat_capacity}>
          <input id="veh_seats" name="seat_capacity" type="number" min={1} max={60} defaultValue={4} required />
        </Field>
        <Field label="Default Driver (optional)" name="assigned_driver_id" errors={fe.assigned_driver_id} className="span-2">
          <select id="veh_drv" name="assigned_driver_id" defaultValue="">
            <option value="">Unlinked</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name} ({d.phone})
              </option>
            ))}
          </select>
        </Field>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: ".9rem" }}>
        <input type="checkbox" name="is_verified" value="true" /> Mark vehicle documents &amp; fitness as verified
      </label>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Add partner vehicle
      </SubmitButton>
    </form>
  );
}

export function VehicleFlagButton({ id, field, current, labelOn, labelOff }: { id: string; field: "is_verified" | "is_active"; current: boolean; labelOn: string; labelOff: string }) {
  const { state, pending, onSubmit } = useActionForm(toggleVehicleFlags);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={current ? "false" : "true"} />
      <SubmitButton pending={pending} pendingText="…" className={current ? "btn btn-outline btn-sm" : "btn btn-teal btn-sm"}>
        {current ? labelOff : labelOn}
      </SubmitButton>
      {state.error && <span className="field-error">{state.error}</span>}
    </form>
  );
}
