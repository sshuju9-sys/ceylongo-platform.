import type { ReactNode } from "react";
import { AppShell } from "./AppShell";
import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/env";

export async function AuthPage({ title, subtitle, children, notice }: { title: string; subtitle?: string; children: ReactNode; notice?: ReactNode }) {
  return (
    <AppShell title={title} subtitle={subtitle}>
      <div className="auth-card">
        {!isSupabaseConfigured() && (
          <Alert tone="warn">Accounts are not available yet: Supabase has not been configured for this site. See docs/PHASE2_SETUP.md.</Alert>
        )}
        {notice}
        {children}
      </div>
    </AppShell>
  );
}
