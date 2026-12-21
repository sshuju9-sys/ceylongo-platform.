"use client";

import { saveFareSettings } from "@/app/actions/admin";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";
import type { VehicleCategory, VehicleCategoryFare } from "@/lib/types";

export function FareSettingsForm({
  category,
  settings,
}: {
  category: VehicleCategory;
  settings?: VehicleCategoryFare;
}) {
  const { state, pending, onSubmit } = useActionForm(saveFareSettings);
  const errors = state.fieldErrors ?? {};
  const amount = (key: keyof Pick<VehicleCategoryFare, "base_fare" | "price_per_km" | "minimum_fare" | "additional_charges">) =>
    settings ? String(settings[key]) : "";

  return (
    <form onSubmit={onSubmit} className="fare-settings-form">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <input type="hidden" name="vehicle_category_id" value={category.id} />
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`base-${category.id}`}>Base fare (LKR)</label>
          <input id={`base-${category.id}`} name="base_fare" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={amount("base_fare")} required />
          {errors.base_fare?.[0] && <span className="field-error">{errors.base_fare[0]}</span>}
        </div>
        <div className="field">
          <label htmlFor={`per-km-${category.id}`}>Price per kilometre (LKR)</label>
          <input id={`per-km-${category.id}`} name="price_per_km" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={amount("price_per_km")} required />
          {errors.price_per_km?.[0] && <span className="field-error">{errors.price_per_km[0]}</span>}
        </div>
        <div className="field">
          <label htmlFor={`minimum-${category.id}`}>Minimum fare (LKR)</label>
          <input id={`minimum-${category.id}`} name="minimum_fare" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={amount("minimum_fare")} required />
          {errors.minimum_fare?.[0] && <span className="field-error">{errors.minimum_fare[0]}</span>}
        </div>
        <div className="field">
          <label htmlFor={`extra-${category.id}`}>Additional charges (LKR)</label>
          <input id={`extra-${category.id}`} name="additional_charges" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={amount("additional_charges")} required />
          {errors.additional_charges?.[0] && <span className="field-error">{errors.additional_charges[0]}</span>}
        </div>
      </div>
      <label className="fare-enable">
        <input type="checkbox" name="is_enabled" value="true" defaultChecked={settings?.is_enabled ?? false} />
        Enable automatic pricing for {category.name}
      </label>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Save {category.name} pricing
      </SubmitButton>
    </form>
  );
}
