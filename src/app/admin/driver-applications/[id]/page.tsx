import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DriverApplicationReviewForm } from "@/components/forms/DriverApplicationReviewForm";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { Alert } from "@/components/ui/Alert";
import {
  applicationFileLabels,
  applicationFileSlots,
  applicationStatusLabels,
  type ApplicationFileSlot,
  type DriverApplicationStatus,
} from "@/lib/driver-applications";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type ApplicationFile = { path: string; name: string; contentType: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("driver_applications").select("reference").eq("id", id).maybeSingle();
  return { title: data?.reference ? `Application ${data.reference}` : "Driver application" };
}

export default async function AdminDriverApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: application, error } = await supabase
    .from("driver_applications")
    .select("id, reference, status, full_name, phone, whatsapp_number, home_area, vehicle_category_id, vehicle_seat_capacity, vehicle_registration_number, vehicle_make_model, airport_pickup, airport_drop, preferred_service_areas, available_days, files, rejection_reason, created_at, submitted_at, vehicle_categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (error || !application || application.status === "draft") notFound();

  const files = (application.files ?? {}) as Partial<Record<ApplicationFileSlot, ApplicationFile>>;
  const category = application.vehicle_categories?.[0] as { name: string } | undefined;
  const appStatus = application.status as DriverApplicationStatus;

  return (
    <AppShell title={`Application ${application.reference}`} subtitle="Applicant information is visible to authorized administrators only." wide>
      <AdminNav active="applications" />
      <a href="/admin/driver-applications" className="btn btn-outline btn-sm">← All applications</a>
      <div className="driver-admin-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Applicant details</h2>
            <span className={`badge ${appStatus === "approved" ? "badge-good" : appStatus === "rejected" ? "badge-bad" : "badge-warn"}`}>
              {applicationStatusLabels[appStatus]}
            </span>
          </div>
          {application.rejection_reason && <Alert tone="error">{application.rejection_reason}</Alert>}
          <dl className="driver-detail-list">
            <dt>Full name</dt><dd>{application.full_name}</dd>
            <dt>Mobile</dt><dd><a href={`tel:${application.phone}`}>{application.phone}</a></dd>
            <dt>WhatsApp</dt><dd><a href={`https://wa.me/${application.whatsapp_number.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer">{application.whatsapp_number}</a></dd>
            <dt>Home area</dt><dd>{application.home_area}</dd>
            <dt>Vehicle type</dt><dd>{category?.name ?? "Unavailable"}</dd>
            <dt>Registration</dt><dd>{application.vehicle_registration_number}</dd>
            <dt>Brand and model</dt><dd>{application.vehicle_make_model}</dd>
            <dt>Passenger seats</dt><dd>{application.vehicle_seat_capacity}</dd>
            <dt>Airport services</dt><dd>{[
              application.airport_pickup ? "Airport pickup" : null,
              application.airport_drop ? "Airport drop" : null,
            ].filter(Boolean).join(", ") || "—"}</dd>
            <dt>Preferred areas</dt><dd>{(application.preferred_service_areas ?? []).join(", ") || "—"}</dd>
            <dt>Available days</dt><dd>{(application.available_days ?? []).join(", ") || "—"}</dd>
            <dt>Submitted</dt><dd>{application.submitted_at ? new Date(application.submitted_at).toLocaleString("en-LK") : "—"}</dd>
          </dl>
        </section>
        <section className="panel">
          <h2>Documents and photos</h2>
          <p className="muted-text">Files are private. Each link requires admin access and expires after one minute.</p>
          <div className="driver-file-list">
            {applicationFileSlots.map((slot) => {
              const file = files[slot];
              return (
                <div className="driver-file-row" key={slot}>
                  <div><strong>{applicationFileLabels[slot]}</strong><small>{file?.name ?? "Not provided"}</small></div>
                  {file ? (
                    <a className="btn btn-outline btn-sm" href={`/api/admin/driver-applications/${application.id}/files/${slot}`}>View securely</a>
                  ) : <span className="muted-text">Optional</span>}
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel driver-admin-review">
          <h2>Review decision</h2>
          <DriverApplicationReviewForm
            applicationId={application.id}
            status={appStatus}
            rejectionReason={application.rejection_reason}
          />
        </section>
      </div>
    </AppShell>
  );
}
