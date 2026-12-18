import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { CustomerStatusButton } from "@/components/forms/ActionButtons";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/booking";

export const metadata: Metadata = { title: "Customers" };

interface CustomerRow {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
  status: "active" | "suspended";
  created_at: string;
  booking_count: number;
}

export default async function AdminCustomersPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_customer_summary");
  const rows = (data ?? []) as CustomerRow[];

  return (
    <AppShell title="Customers" subtitle="Registered customers and account status." wide>
      <AdminNav active="customers" />
      {error && <p className="field-error">Could not load customers.</p>}
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No customers have registered yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Bookings</th>
                <th>Joined</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.full_name || "—"}</strong>
                  </td>
                  <td>{c.email}</td>
                  <td>{c.phone ?? "—"}</td>
                  <td>{Number(c.booking_count)}</td>
                  <td>{formatDate(c.created_at)}</td>
                  <td>
                    <span className={`badge ${c.status === "active" ? "badge-good" : "badge-bad"}`}>{c.status === "active" ? "Active" : "Suspended"}</span>
                  </td>
                  <td>
                    <CustomerStatusButton userId={c.id} status={c.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted-text">Showing up to 500 most recent customers. Drivers and staff accounts are managed in later phases.</p>
    </AppShell>
  );
}
