import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AccountNav } from "@/components/site/Nav";
import { BookingCard } from "@/components/site/BookingCard";
import { MarkReadButton } from "@/components/forms/ActionButtons";
import { Alert } from "@/components/ui/Alert";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, isClosed } from "@/lib/booking";
import type { BookingWithCategory, NotificationRow } from "@/lib/types";

export const metadata: Metadata = { title: "My trips" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const user = await requireUser("/account");
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: bookingRows, error }, { data: noteRows }] = await Promise.all([
    supabase.from("bookings").select("*, vehicle_categories(name)").eq("customer_id", user.id).order("pickup_at", { ascending: false }).limit(200),
    supabase.from("notifications").select("id, title, body, is_read, created_at, booking_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
  ]);

  const bookings = (bookingRows ?? []) as BookingWithCategory[];
  const notes = (noteRows ?? []) as NotificationRow[];
  const now = Date.now();
  const upcoming = bookings.filter((b) => !isClosed(b.status) && new Date(b.pickup_at).getTime() >= now).sort((a, b) => +new Date(a.pickup_at) - +new Date(b.pickup_at));
  const previous = bookings.filter((b) => !upcoming.includes(b));
  const unread = notes.filter((n) => !n.is_read).length;
  const firstName = (user.profile?.full_name || "there").split(" ")[0];

  return (
    <AppShell title={`Hello, ${firstName}`} subtitle="Your upcoming and previous trips.">
      <AccountNav active="trips" />
      {sp.password === "updated" && <Alert tone="success">Your password has been updated.</Alert>}
      {error && <Alert tone="error">We could not load your bookings. Please refresh the page.</Alert>}

      <div className="stat-row">
        <div className="stat">
          <strong>{upcoming.length}</strong>
          <span>Upcoming</span>
        </div>
        <div className="stat">
          <strong>{bookings.filter((b) => b.status === "completed").length}</strong>
          <span>Completed</span>
        </div>
        <div className="stat">
          <strong>{bookings.length}</strong>
          <span>All bookings</span>
        </div>
      </div>

      <section className="panel">
        <h2>Upcoming trips</h2>
        {upcoming.length === 0 ? (
          <div className="empty-state">
            <p>You have no upcoming trips.</p>
            <a href="/book" className="btn btn-coral">
              Book your ride
            </a>
          </div>
        ) : (
          <div className="trip-list">
            {upcoming.map((b) => (
              <BookingCard key={b.id} booking={b} href={`/account/bookings/${b.id}`} />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Previous trips</h2>
        {previous.length === 0 ? (
          <p className="muted-text">Completed, cancelled and past bookings will appear here.</p>
        ) : (
          <div className="trip-list">
            {previous.map((b) => (
              <BookingCard key={b.id} booking={b} href={`/account/bookings/${b.id}`} />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Recent updates</h2>
          {unread > 0 && <MarkReadButton />}
        </div>
        {notes.length === 0 ? (
          <p className="muted-text">No updates yet.</p>
        ) : (
          <ul className="note-list">
            {notes.map((n) => (
              <li key={n.id} className={n.is_read ? "" : "unread"}>
                <strong>{n.title}</strong>
                <span>{n.body}</span>
                <small>{formatDateTime(n.created_at)}</small>
              </li>
            ))}
          </ul>
        )}
        <p className="muted-text">In-app updates only. Email and WhatsApp messages are not connected yet.</p>
      </section>
    </AppShell>
  );
}
