import type { Metadata } from "next";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Sections";
import { bookingTypes } from "@/lib/content";

export const metadata: Metadata = { title: "Book a ride" };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// Phase 1 stub: shows the trip details captured from the homepage form.
// The full multi-step booking flow, pricing and persistence arrive in Phase 2.
export default async function BookPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const typeLabel = bookingTypes.find((t) => t.value === one(p.type))?.label;
  const rows: [string, string | undefined][] = [
    ["Trip type", typeLabel],
    ["Pickup", one(p.pickup)],
    ["Destination", one(p.destination)],
    ["Date", one(p.date)],
    ["Time", one(p.time)],
    ["Passengers", one(p.passengers)],
  ];
  const filled = rows.filter(([, v]) => v);

  return (
    <>
      <Header />
      <main className="page-pad">
        <div className="container">
          <p className="eyebrow" style={{ color: "var(--teal)" }}>Booking</p>
          <h1 style={{ fontSize: "clamp(2rem,5vw,3.2rem)", marginTop: 10 }}>Booking opens in the next build phase</h1>
          <p style={{ marginTop: 14, maxWidth: 560, color: "rgba(251,247,238,.75)" }}>
            Customer accounts, vehicle selection, estimated pricing and booking confirmation are being built next. Nothing has been booked or saved.
          </p>
          {filled.length > 0 && (
            <div className="summary">
              {filled.map(([k, v]) => (
                <div key={k}>
                  <strong>{k}:</strong> {v}
                </div>
              ))}
            </div>
          )}
          <p style={{ marginTop: 28 }}>
            <a href="/" className="btn btn-ghost">Back to home</a>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
