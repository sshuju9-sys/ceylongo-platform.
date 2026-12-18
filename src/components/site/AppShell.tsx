import type { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Sections";
import { getCurrentUser, headerUser } from "@/lib/auth";

// Shell for signed-in / functional pages: midnight title band + ivory body.
export async function AppShell({
  title,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const user = await getCurrentUser();
  return (
    <>
      <Header user={headerUser(user)} />
      <div className="app-hero">
        <div className="container">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <main className={`container app-body ${wide ? "wide" : ""}`}>{children}</main>
      <Footer />
    </>
  );
}
