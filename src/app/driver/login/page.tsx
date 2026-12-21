import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/site/AuthCard";
import { LoginForm } from "@/components/forms/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Driver Sign In" };

export default async function DriverLoginPage() {
  const user = await getCurrentUser();
  if (user) {
    if (user.profile?.role === "driver" && user.profile.status === "active") redirect("/driver");
    redirect(user.profile?.role === "admin" && user.profile.status === "active" ? "/admin" : "/account");
  }

  return (
    <AuthPage
      title="Driver Portal"
      subtitle="Sign in with the account linked to your approved CeylonGo driver profile."
    >
      <Alert tone="warn">
        Driver account linking and portal access are not enabled until the database integration has been validated.
      </Alert>
      <LoginForm next="/driver" />
      <p className="auth-links">
        <a href="/driver-register">Apply to become a driver partner</a>
        <a href="/driver-status">Check an application status</a>
        <a href="/login">Staff &amp; admin sign in</a>
      </p>
    </AuthPage>
  );
}
