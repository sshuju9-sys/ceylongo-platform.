import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { TrackBookingForm } from "@/components/forms/TrackBookingForm";

export const metadata: Metadata = { title: "Track booking" };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const sp = await searchParams;
  const initialRef = (sp.ref ?? "").replace(/[^A-Za-z0-9-]/g, "").toUpperCase().slice(0, 20);

  return (
    <AppShell
      title="Track your booking"
      subtitle="Enter your booking reference and phone number to check your current trip status."
    >
      <TrackBookingForm initialRef={initialRef} />
    </AppShell>
  );
}
