import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import "@/styles/ceylongo.css";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display-var", display: "swap" });
const sans = Manrope({ subsets: ["latin"], variable: "--font-sans-var", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CeylonGo | Your Journey, Our Destination.", template: "%s | CeylonGo" },
  description:
    "Book reliable transportation for airport transfers, city rides and long-distance journeys across Sri Lanka.",
  openGraph: {
    title: "CeylonGo",
    description: "Airport transfers, city rides and long-distance journeys across Sri Lanka.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#0B1B33", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
