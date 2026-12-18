import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/site/AuthCard";
import { RegisterForm } from "@/components/forms/AuthForms";
import { getCurrentUser } from "@/lib/auth";
import { safeNext } from "@/lib/booking";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getCurrentUser()) redirect(next);

  return (
    <AuthPage title="Create your account" subtitle="Book rides and follow every trip in one place.">
      <RegisterForm next={next} />
      <p className="auth-links">
        <span>
          Already registered? <a href={`/login?next=${encodeURIComponent(next)}`}>Log in</a>
        </span>
      </p>
    </AuthPage>
  );
}
