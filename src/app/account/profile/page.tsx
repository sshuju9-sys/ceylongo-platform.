import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AccountNav } from "@/components/site/Nav";
import { ProfileForm } from "@/components/forms/ProfileForm";
import { NewPasswordForm } from "@/components/forms/AuthForms";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser("/account/profile");
  return (
    <AppShell title="Your profile" subtitle="Keep your contact details up to date.">
      <AccountNav active="profile" />
      <section className="panel narrow-panel">
        <h2>Details</h2>
        <ProfileForm fullName={user.profile?.full_name ?? ""} phone={user.profile?.phone ?? ""} email={user.email} />
      </section>
      <section className="panel narrow-panel">
        <h2>Change password</h2>
        <NewPasswordForm />
      </section>
    </AppShell>
  );
}
