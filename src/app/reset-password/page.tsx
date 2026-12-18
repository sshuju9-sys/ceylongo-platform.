import type { Metadata } from "next";
import { AuthPage } from "@/components/site/AuthCard";
import { NewPasswordForm } from "@/components/forms/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password" };

// Reached from the email link via /auth/callback, which has already created a session.
export default async function ResetPasswordPage() {
  const user = await getCurrentUser();
  return (
    <AuthPage title="Choose a new password">
      {user ? (
        <NewPasswordForm redirectAfter />
      ) : (
        <>
          <Alert tone="error">This reset link is invalid or has expired.</Alert>
          <p className="auth-links">
            <a href="/forgot-password">Request a new link</a>
          </p>
        </>
      )}
    </AuthPage>
  );
}
