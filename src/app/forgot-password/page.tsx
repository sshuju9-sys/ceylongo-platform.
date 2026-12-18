import type { Metadata } from "next";
import { AuthPage } from "@/components/site/AuthCard";
import { ForgotPasswordForm } from "@/components/forms/AuthForms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage title="Reset your password" subtitle="Enter your email and we will send you a reset link.">
      <ForgotPasswordForm />
      <p className="auth-links">
        <a href="/login">Back to log in</a>
      </p>
    </AuthPage>
  );
}
