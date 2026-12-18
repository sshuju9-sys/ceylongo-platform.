import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { createClient } from "@/lib/supabase/server";
import { bookingTypeLabels, colomboDayRangeIso, formatDateTime, statusMeta } from "@/lib/booking";
import type { BookingStatus, BookingWithCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Bookings" };
export const dynamic = "force-dynamic";

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; date?: string }>;
}) {
  const sp = await searchParams;
  const status = (Object.keys(statusMeta) as BookingStatus[]).find((s) => s === sp.status);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : "";
  // Keep only characters that are safe inside a PostgREST filter.
  const q = (sp.q ?? "").replace(/[^A-Za-z0-9 \-@.+]/g, "").trim().slice(0, 60);

  const supabase = await createClient();
  let query = supabase
    .from("bookings")
    .select("*, vehicle_categories(name), drivers(full_name, phone), vehicles(registration_number, make_model)")
    .order("created_at", { ascending: false })
    .limit(120);

  if (status) query = query.eq("status", status);
  if (date) {
    const { start, end } = colomboDayRangeIso(date);
    query = query.gte("pickup_at", start).lt("pickup_at", end);
  }
  if (q) {
    query = query.or(
      `reference.ilike.%${q}%,contact_name.ilike.%${q}%,contact_phone.ilike.%${q}%,pickup_location.ilike.%${q}%,destination.ilike.%${q}%`
    );
  }

  let { data, error } = await query;
  // Graceful fallback if drivers/vehicles join fails before migration 2 is applied
  if (error) {
    let fallbackQuery = supabase
      .from("bookings")
      .select("*, vehicle_categories(name)")
      .order("created_at", { ascending: false })
      .limit(120);
    if (status) fallbackQuery = fallbackQuery.eq("status", status);
    if (date) {
      const { start, end } = colomboDayRangeIso(date);
      fallbackQuery = fallbackQuery.gte("pickup_at", start).lt("pickup_at", end);
    }
    if (q) {
      fallbackQuery = fallbackQuery.or(
        `reference.ilike.%${q}%,contact_name.ilike.%${q}%,contact_phone.ilike.%${q}%,pickup_location.ilike.%${q}%,destination.ilike.%${q}%`
      );
    }
    const res = await fallbackQuery;
    data = res.data;
    error = res.error;
  }

  const rows = (data ?? []) as BookingWithCategory[];

  return (
    <AppShell title="Bookings" subtitle="Review guest and customer requests, verify availability, and assign drivers & vehicles." wide>
      <AdminNav active="bookings" />
      <form method="get" className="filter-bar">
        <input name="q" defaultValue={q} placeholder="Search ref, name, phone, pickup or destination" aria-label="Search bookings" />
        <select name="status" defaultValue={status ?? ""} aria-label="Filter by status">
          <option value="">All statuses</option>
          {(Object.keys(statusMeta) as BookingStatus[]).map((s) => (
            <option key={s} value={s}>
              {statusMeta[s].label}
            </option>
          ))}
        </select>
        <input name="date" type="date" defaultValue={date} aria-label="Filter by travel date" />
        <button type="submit" className="btn btn-dark">
          Filter
        </button>
        {(q || status || date) && (
          <a href="/admin/bookings" className="btn btn-outline">
            Clear
          </a>
        )}
      </form>

      {error && <p className="field-error">Could not load bookings.</p>}
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No bookings match these filters.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer &amp; Phone</th>
                <th>Route</th>
                <th>Travel Date &amp; Time</th>
                <th>Type / Vehicle</th>
                <th>Assignment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>
                    <a href={`/admin/bookings/${b.id}`}>
                      <strong>{b.reference}</strong>
                    </a>
                  </td>
                  <td>
                    <div>
                      <strong>{b.contact_name}</strong>
                    </div>
                    <small className="muted-text">{b.contact_phone}</small>
                  </td>
                  <td>
                    {b.pickup_location} → {b.destination}
                  </td>
                  <td>{formatDateTime(b.pickup_at)}</td>
                  <td>
                    <div>{bookingTypeLabels[b.booking_type]}</div>
                    <small className="muted-text">
                      {b.vehicle_categories?.name ?? "—"} · {b.passengers} pax
                    </small>
                  </td>
                  <td>
                    {b.drivers ? (
                      <div>
                        <strong>{b.drivers.full_name}</strong>
                        <div className="muted-text" style={{ fontSize: ".8rem" }}>
                          {b.vehicles?.registration_number ?? "—"}
                        </div>
                      </div>
                    ) : (
                      <span className="muted-text">Unassigned</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted-text">Showing up to 120 most recent matches.</p>
    </AppShell>
  );
}
