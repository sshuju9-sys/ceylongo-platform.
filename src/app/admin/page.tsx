import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import { BookingCard } from "@/components/site/BookingCard";
import { Alert } from "@/components/ui/Alert";
import { createClient } from "@/lib/supabase/server";
import { colomboDayEndIso, colomboDayStartIso } from "@/lib/booking";
import type { BookingWithCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Admin overview" };
export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const head = { count: "exact", head: true } as const;

  const [total, pending, confirmed, today, locationsRes, driversRes, vehiclesRes, recent] = await Promise.all([
    supabase.from("bookings").select("id", head),
    supabase.from("bookings").select("id", head).in("status", ["pending_assignment", "submitted", "awaiting_driver"]),
    supabase.from("bookings").select("id", head).eq("status", "driver_confirmed"),
    supabase.from("bookings").select("id", head).gte("pickup_at", colomboDayStartIso()).lt("pickup_at", colomboDayEndIso()),
    supabase.from("service_locations").select("id", head).eq("is_active", true),
    supabase.from("drivers").select("id", head).eq("is_verified", true).eq("is_active", true),
    supabase.from("vehicles").select("id", head).eq("is_verified", true).eq("is_active", true),
    supabase.from("bookings").select("*, vehicle_categories(name)").order("created_at", { ascending: false }).limit(8),
  ]);

  const migrationPending = !!locationsRes.error || !!driversRes.error || !!vehiclesRes.error;

  const cards = [
    { label: "Total bookings", value: total.count ?? 0, href: "/admin/bookings" },
    { label: "Pending assignment", value: pending.count ?? 0, href: "/admin/bookings?status=pending_assignment" },
    { label: "Confirmed trips", value: confirmed.count ?? 0, href: "/admin/bookings?status=driver_confirmed" },
    { label: "Pickups today", value: today.count ?? 0, href: "/admin/bookings" },
    { label: "Active locations", value: locationsRes.count ?? 0, href: "/admin/locations" },
    { label: "Verified drivers", value: driversRes.count ?? 0, href: "/admin/fleet" },
    { label: "Verified vehicles", value: vehiclesRes.count ?? 0, href: "/admin/fleet" },
  ];
  const recentBookings = (recent.data ?? []) as BookingWithCategory[];

  return (
    <AppShell title="Admin" subtitle="Bookings, verified fleet assignments, and Batticaloa–Akkaraipattu corridor management." wide>
      <AdminNav active="overview" />

      {migrationPending && (
        <Alert tone="warn">
          Database setup incomplete: run migrations <code>20261217000001_add_pending_assignment_enum.sql</code> and{" "}
          <code>20261217000002_corridor_guest_bookings.sql</code> in Supabase SQL Editor to enable corridor locations, guest bookings, and fleet assignments.
        </Alert>
      )}

      <div className="stat-row">
        {cards.map((c) => (
          <a key={c.label} href={c.href} className="stat">
            <strong>{c.value}</strong>
            <span>{c.label}</span>
          </a>
        ))}
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Latest booking requests</h2>
          <a href="/admin/bookings" className="btn btn-outline btn-sm">
            View all bookings
          </a>
        </div>
        {recentBookings.length === 0 ? (
          <p className="muted-text">No bookings yet.</p>
        ) : (
          <div className="trip-list">
            {recentBookings.map((b) => (
              <BookingCard key={b.id} booking={b} href={`/admin/bookings/${b.id}`} />
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
