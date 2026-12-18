import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";

export const metadata: Metadata = {
  title: "About CeylonGo",
  description:
    "Learn about CeylonGo, our mission and vision, and the people-first goal behind easier airport transportation in Sri Lanka.",
};

export default function AboutPage() {
  return (
    <AppShell title="About CeylonGo" subtitle="Your Journey, Our Destination.">
      <div className="about-content">
        <section className="about-intro" aria-labelledby="about-intro-title">
          <div className="about-intro-copy">
            <p className="eyebrow">About CeylonGo</p>
            <h2 id="about-intro-title">A simpler way to plan your airport journey.</h2>
            <p>
              CeylonGo is a Sri Lankan airport transfer booking platform focused on making airport transportation simple,
              convenient and reliable.
            </p>
            <p>
              Our goal is to connect passengers with trusted transport partners, helping individuals and families arrange
              their airport pickup and drop-off journeys with greater peace of mind.
            </p>
            <p>
              Whether you are travelling abroad or returning home, CeylonGo aims to make your journey easier from the
              moment you book.
            </p>
          </div>
          <aside className="about-brand-card" aria-label="CeylonGo, Your Journey, Our Destination">
            <span className="about-brand-eyebrow">Made for the journey ahead</span>
            <svg className="about-route-art" viewBox="0 0 360 160" fill="none" aria-hidden="true">
              <path d="M25 116C77 116 70 42 130 42s52 76 112 76 55-42 93-42" />
              <circle cx="25" cy="116" r="8" />
              <circle cx="335" cy="76" r="8" />
              <circle cx="130" cy="42" r="5" />
              <circle cx="242" cy="118" r="5" />
            </svg>
            <p>Your Journey,<br />Our Destination.</p>
          </aside>
        </section>

        <section className="about-principles" aria-label="Our mission and vision">
          <article className="about-principle about-mission">
            <p className="eyebrow">Our mission</p>
            <h2>Make every connection count.</h2>
            <p>
              To make airport transportation in Sri Lanka more accessible, convenient and dependable through technology.
            </p>
          </article>
          <article className="about-principle about-vision">
            <p className="eyebrow">Our vision</p>
            <h2>Connect journeys across Sri Lanka.</h2>
            <p>
              To become a trusted airport transportation platform connecting passengers and transport partners across Sri
              Lanka.
            </p>
          </article>
        </section>

        <section className="founder-message" aria-labelledby="founder-message-title">
          <div className="founder-message-aside">
            <span className="founder-quote-mark" aria-hidden="true">“</span>
            <p className="eyebrow">A note from our founder</p>
            <h2 id="founder-message-title">A Message from Our Founder &amp; CEO</h2>
            <div className="founder-signature">
              <span className="founder-signature-line" aria-hidden="true" />
              <span>Founder</span>
            </div>
          </div>
          <div className="founder-message-copy">
            <p>At CeylonGo, we believe every journey deserves a smooth beginning and a comfortable ending.</p>
            <p>I started CeylonGo with a simple vision: to make airport transportation easier and more accessible for people across Sri Lanka.</p>
            <p>
              We are building more than a booking platform. We are working towards creating a reliable connection between
              passengers and transport partners, supported by technology, trust and customer care.
            </p>
            <p>This is just the beginning of our journey, and we look forward to growing together with you.</p>
            <p>Thank you for being part of CeylonGo.</p>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
