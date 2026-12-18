import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { WhatsAppContact } from "@/components/site/WhatsAppContact";
import "./globals.css";
import "@/styles/ceylongo.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display-var", display: "swap" });
const sans = Manrope({ subsets: ["latin"], variable: "--font-sans-var", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CeylonGo | Your Journey, Our Destination.", template: "%s | CeylonGo" },
  description:
    "Book reliable Sri Lankan airport transfers and local travel across Batticaloa to Akkaraipattu without creating an account.",
  openGraph: {
    title: "CeylonGo",
    description: "Airport transfers and Batticaloa–Akkaraipattu local travel across Sri Lanka.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#0B1B33", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        {children}
        <WhatsAppContact variant="floating" />
      </body>
    </html>
  );
}
