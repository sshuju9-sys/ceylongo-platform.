import type { Metadata } from "next";
import { FareSettingsForm } from "@/components/forms/AdminFareForms";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { Alert } from "@/components/ui/Alert";
import { createClient } from "@/lib/supabase/server";
import type { VehicleCategory, VehicleCategoryFare } from "@/lib/types";

export const metadata: Metadata = { title: "Fare settings (admin)" };
export const dynamic = "force-dynamic";

export default async function AdminFaresPage() {
  const supabase = await createClient();
  const [categoriesResult, faresResult] = await Promise.all([
    supabase.from("vehicle_categories").select("*").order("sort_order"),
    supabase.from("vehicle_category_fares").select("*"),
  ]);
  const categories = (categoriesResult.data ?? []) as VehicleCategory[];
  const fares = (faresResult.data ?? []) as VehicleCategoryFare[];
  const faresByCategory = new Map(fares.map((fare) => [fare.vehicle_category_id, fare]));

  return (
    <AppShell title="Fare settings" subtitle="Configure automatic LKR estimates by vehicle category. No prices are enabled until you set and activate them." wide>
      <AdminNav active="fares" />
      {(categoriesResult.error || faresResult.error) && (
        <Alert tone="warn">
          Could not load fare settings. Apply the hybrid fare calculator migration and verify your admin access.
        </Alert>
      )}
      {categories.length === 0 ? (
        <section className="panel"><p className="muted-text">No vehicle categories are available.</p></section>
      ) : (
        <div className="fare-settings-grid">
          {categories.map((category) => (
            <section className="panel" key={category.id}>
              <div className="panel-head">
                <h2>{category.name}</h2>
                <span className={`badge ${faresByCategory.get(category.id)?.is_enabled ? "badge-good" : "badge-muted"}`}>
                  {faresByCategory.get(category.id)?.is_enabled ? "Automatic pricing on" : "Manual quotation"}
                </span>
              </div>
              <p className="muted-text">Configure only the amounts approved for this vehicle category. Final estimates are rounded to the nearest LKR.</p>
              <FareSettingsForm category={category} settings={faresByCategory.get(category.id)} />
            </section>
          ))}
        </div>
      )}
    </AppShell>
  );
}
