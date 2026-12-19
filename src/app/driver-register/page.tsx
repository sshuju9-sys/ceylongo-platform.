import type { Metadata } from "next";
import { DriverRegistrationForm } from "@/components/forms/DriverRegistrationForm";
import { AppShell } from "@/components/site/AppShell";
import { createClient } from "@/lib/supabase/server";
import type { VehicleCategory } from "@/lib/types";

export const metadata: Metadata = {
  title: "Become a Driver Partner",
  description: "Apply to join CeylonGo's airport transfer partner network across Sri Lanka.",
};
export const dynamic = "force-dynamic";

export default async function DriverRegisterPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("vehicle_categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");
  return (
    <AppShell
      title="Become a CeylonGo Driver Partner"
      subtitle="Join our growing network of airport transfer partners across Sri Lanka."
      wide
    >
      <div className="driver-register-layout">
        <DriverRegistrationForm categories={(data ?? []) as VehicleCategory[]} />
        <aside className="driver-register-aside">
          <span className="eyebrow">Partner with CeylonGo</span>
          <h2>Good journeys begin with great local drivers.</h2>
          <p>Share your details and our team will review your application. You will hear from us after your documents have been checked.</p>
          <ul>
            <li><span>01</span> Submit your details and documents</li>
            <li><span>02</span> Our team verifies your information</li>
            <li><span>03</span> We contact you with an update</li>
          </ul>
          <p className="driver-register-aside-note">Applications are reviewed by our team. Approval is never automatic.</p>
        </aside>
      </div>
    </AppShell>
  );
}
