import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { Alert } from "@/components/ui/Alert";
import {
  applicationStatusLabels,
  applicationStatuses,
  type DriverApplicationStatus,
} from "@/lib/driver-applications";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Driver applications (admin)" };
export const dynamic = "force-dynamic";

export default async function AdminDriverApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status = applicationStatuses.find((value) => value === params.status);
  const supabase = await createClient();
  let query = supabase
    .from("driver_applications")
    .select("id, reference, status, full_name, phone, home_area, vehicle_registration_number, created_at, submitted_at")
    .neq("status", "draft")
    .order("submitted_at", { ascending: false })
    .limit(200);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  const applications = (data ?? []) as {
    id: string;
    reference: string;
    status: DriverApplicationStatus;
    full_name: string;
    phone: string;
    home_area: string;
    vehicle_registration_number: string;
    submitted_at: string;
  }[];

  return (
    <AppShell title="Driver applications" subtitle="Review partner applications and verify uploaded documents securely." wide>
      <AdminNav active="applications" />
      {error && (
        <Alert tone="warn">
          Could not load applications. Apply the driver partner application migration and confirm your admin access.
        </Alert>
      )}
      <form method="get" className="filter-bar">
        <select name="status" defaultValue={status ?? ""} aria-label="Filter by application status">
          <option value="">All statuses</option>
          {applicationStatuses.map((value) => (
            <option key={value} value={value}>{applicationStatusLabels[value]}</option>
          ))}
        </select>
        <button type="submit" className="btn btn-dark">Filter</button>
        {status && <a href="/admin/driver-applications" className="btn btn-outline">Clear</a>}
      </form>
      {applications.length === 0 ? (
        <section className="panel"><p className="muted-text">No applications to review.</p></section>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Reference</th><th>Applicant</th><th>Phone</th><th>Home area</th><th>Vehicle</th><th>Status</th><th>Submitted</th></tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <td><a href={`/admin/driver-applications/${application.id}`}><strong>{application.reference}</strong></a></td>
                  <td>{application.full_name}</td>
                  <td>{application.phone}</td>
                  <td>{application.home_area}</td>
                  <td>{application.vehicle_registration_number}</td>
                  <td><span className={`badge ${application.status === "approved" ? "badge-good" : application.status === "rejected" ? "badge-bad" : "badge-warn"}`}>
                    {applicationStatusLabels[application.status]}
                  </span></td>
                  <td>{application.submitted_at ? new Date(application.submitted_at).toLocaleDateString("en-LK") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted-text">Showing up to 200 most recent applications.</p>
    </AppShell>
  );
}
