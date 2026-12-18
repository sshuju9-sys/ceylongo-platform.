import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/site/AuthCard";
import { LoginForm } from "@/components/forms/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/booking";

export const metadata: Metadata = { title: "Staff & Admin Sign In" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next, "/admin");
  const user = await getCurrentUser();
  if (user) {
    redirect(user.profile?.role === "admin" ? next : "/account");
  }

  return (
    <AuthPage
      title="Staff & Admin Sign In"
      subtitle="Customers can book and track rides without signing in."
      notice={sp.error === "link" ? <Alert tone="error">That link is invalid or has expired. Please try again.</Alert> : null}
    >
      <LoginForm next={next} />
      <p className="auth-links">
        <a href="/forgot-password">Forgot your password?</a>
        <a href="/book">Book a ride as a guest →</a>
      </p>
    </AuthPage>
  );
}
