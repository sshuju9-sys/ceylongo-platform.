import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { AdminLocationForm, LocationRowActions } from "@/components/forms/AdminLocationForms";
import { Alert } from "@/components/ui/Alert";
import { createClient } from "@/lib/supabase/server";
import type { ServiceLocation } from "@/lib/types";

export const metadata: Metadata = { title: "Locations (admin)" };
export const dynamic = "force-dynamic";

export default async function AdminLocationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; district?: string; role?: string; active?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const district = sp.district === "Batticaloa" || sp.district === "Ampara" ? sp.district : "";
  const role = sp.role === "main_route" || sp.role === "nearby_connected" ? sp.role : "";
  const activeFilter = sp.active === "true" || sp.active === "false" ? sp.active : "";

  const supabase = await createClient();
  let query = supabase.from("service_locations").select("*").order("latitude", { ascending: false }).limit(300);
  if (district) query = query.eq("district", district);
  if (role) query = query.eq("corridor_role", role);
  if (activeFilter) query = query.eq("is_active", activeFilter === "true");

  const { data, error } = await query;
  let rows = (data ?? []) as ServiceLocation[];
  if (q) {
    rows = rows.filter(
      (l) =>
        l.name_en.toLowerCase().includes(q) ||
        l.name_ta.toLowerCase().includes(q) ||
        l.ds_division.toLowerCase().includes(q) ||
        (l.alt_names ?? []).some((a) => a.toLowerCase().includes(q))
    );
  }

  return (
    <AppShell title="Service Locations" subtitle="Manage verified Batticaloa-to-Akkaraipattu towns, villages, and suburbs. Locations used by bookings are never deleted." wide>
      <AdminNav active="locations" />

      {error && (
        <Alert tone="warn">
          Could not load locations table. Ensure the latest Supabase SQL migrations have been applied.
        </Alert>
      )}

      <section className="panel">
        <h2>Add a new town or village</h2>
        <AdminLocationForm />
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Corridor Directory ({rows.length})</h2>
        </div>

        <form method="get" className="filter-bar">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search English, Tamil, or DS division" aria-label="Search locations" />
          <select name="district" defaultValue={district} aria-label="Filter by district">
            <option value="">All districts</option>
            <option value="Batticaloa">Batticaloa</option>
            <option value="Ampara">Ampara</option>
          </select>
          <select name="role" defaultValue={role} aria-label="Filter by corridor role">
            <option value="">All corridor roles</option>
            <option value="main_route">Main route</option>
            <option value="nearby_connected">Nearby connected</option>
          </select>
          <select name="active" defaultValue={activeFilter} aria-label="Filter by status">
            <option value="">Active &amp; Inactive</option>
            <option value="true">Active only</option>
            <option value="false">Inactive only</option>
          </select>
          <button type="submit" className="btn btn-dark">
            Filter
          </button>
          {(q || district || role || activeFilter) && (
            <a href="/admin/locations" className="btn btn-outline">
              Clear
            </a>
          )}
        </form>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Location (EN / தமிழ்)</th>
                <th>District &amp; DS Division</th>
                <th>Corridor Role</th>
                <th>Coordinates &amp; Source</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td>
                    <div>
                      <strong>{l.name_en}</strong>
                    </div>
                    {l.name_ta && <div className="muted-text">{l.name_ta}</div>}
                    {l.alt_names?.length > 0 && <small className="muted-text">Also: {l.alt_names.join(", ")}</small>}
                  </td>
                  <td>
                    <div>{l.district}</div>
                    <small className="muted-text">{l.ds_division || "—"}</small>
                  </td>
                  <td>
                    <span className={`badge ${l.corridor_role === "main_route" ? "badge-info" : "badge-muted"}`}>
                      {l.corridor_role === "main_route" ? "Main route" : "Nearby connected"}
                    </span>
                    <div className="muted-text" style={{ fontSize: ".78rem", marginTop: 4 }}>
                      {l.place_type}
                    </div>
                  </td>
                  <td>
                    <div>
                      {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
                    </div>
                    <small className="muted-text">
                      {l.provider}
                      {l.provider_place_id ? ` · ${l.provider_place_id}` : ""}
                    </small>
                  </td>
                  <td>
                    <span className={`badge ${l.is_active ? "badge-good" : "badge-bad"}`}>{l.is_active ? "Active" : "Inactive"}</span>
                  </td>
                  <td>
                    <LocationRowActions loc={l} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
