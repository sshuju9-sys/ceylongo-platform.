import type { Metadata } from "next";
import { DriverApplicationStatusForm } from "@/components/forms/DriverApplicationStatusForm";
import { AppShell } from "@/components/site/AppShell";

export const metadata: Metadata = { title: "Check driver application status" };

export default async function DriverApplicationStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const params = await searchParams;
  const reference = /^CGD-[A-Fa-f0-9]{10}$/.test(params.reference ?? "") ? params.reference!.toUpperCase() : "";
  return (
    <AppShell title="Application status" subtitle="Securely check the progress of your CeylonGo driver partner application.">
      <section className="panel narrow-panel">
        <DriverApplicationStatusForm reference={reference} />
      </section>
    </AppShell>
  );
}
