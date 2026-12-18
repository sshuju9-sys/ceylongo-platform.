import type { ReactNode } from "react";
import { AppShell } from "@/components/site/AppShell";
import { Alert } from "@/components/ui/Alert";
import { requireUser } from "@/lib/auth";

// Guards every /account page (middleware redirects anonymous visitors first).
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/account");
  if (user.profile?.status === "suspended") {
    return (
      <AppShell title="Account suspended">
        <Alert tone="error">Your account has been suspended. Please contact CeylonGo support.</Alert>
        <form action="/auth/logout" method="post" style={{ marginTop: 20 }}>
          <button type="submit" className="btn btn-dark">
            Log out
          </button>
        </form>
      </AppShell>
    );
  }
  return children;
}
