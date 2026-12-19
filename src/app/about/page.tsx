import Image from "next/image";
import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";

export const metadata: Metadata = {
  title: "About CeylonGo",
  description:
    "Learn about CeylonGo, our mission and vision, and our goal of making airport transportation easier across Sri Lanka.",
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
              CeylonGo is a Sri Lankan airport transfer booking platform for airport pickups, airport drops and pre-booked
              transfers.
            </p>
            <p>
              We started CeylonGo to make arranging airport transportation feel more straightforward. Our platform is
              being built to connect customers with verified driver partners, helping passengers plan their journey with
              greater confidence.
            </p>
            <p>
              Our initial service focus is Batticaloa, Kalmunai and Akkaraipattu, with a vision to grow step by step
              across Sri Lanka.
            </p>
            <ul className="about-service-list" aria-label="CeylonGo services">
              <li>Airport pickup</li>
              <li>Airport drop</li>
              <li>Pre-booked transfers</li>
            </ul>
          </div>
          <aside className="about-brand-card" aria-label="CeylonGo service focus">
            <span className="about-brand-eyebrow">Made for the journey ahead</span>
            <svg className="about-route-art" viewBox="0 0 360 160" fill="none" aria-hidden="true">
              <path d="M25 116C77 116 70 42 130 42s52 76 112 76 55-42 93-42" />
              <circle cx="25" cy="116" r="8" />
              <circle cx="335" cy="76" r="8" />
              <circle cx="130" cy="42" r="5" />
              <circle cx="242" cy="118" r="5" />
            </svg>
            <div>
              <p>Airport journeys, made simpler.</p>
              <span className="about-focus-note">Starting with Batticaloa, Kalmunai and Akkaraipattu.</span>
            </div>
          </aside>
        </section>

        <section className="about-principles" aria-label="Our mission and vision">
          <article className="about-principle about-mission">
            <p className="eyebrow">Our mission</p>
            <h2>Make airport travel easier to arrange.</h2>
            <p>
              To make airport transportation easier, more convenient and more accessible through a simple booking
              experience and trusted driver partnerships.
            </p>
          </article>
          <article className="about-principle about-vision">
            <p className="eyebrow">Our vision</p>
            <h2>Connect more journeys across Sri Lanka.</h2>
            <p>
              To build a reliable airport transportation booking platform that can grow across Sri Lanka and serve more
              communities over time.
            </p>
          </article>
        </section>

        <section className="about-why" aria-labelledby="about-why-title">
          <div className="about-why-heading">
            <p className="eyebrow">Why CeylonGo</p>
            <h2 id="about-why-title">Thoughtful travel starts with a clear plan.</h2>
          </div>
          <div className="about-why-grid">
            <article className="about-why-card">
              <span className="about-why-index" aria-hidden="true">01</span>
              <h3>Plan ahead</h3>
              <p>Share your airport journey details in advance and arrange a pickup or drop through one booking experience.</p>
            </article>
            <article className="about-why-card">
              <span className="about-why-index" aria-hidden="true">02</span>
              <h3>Local beginnings</h3>
              <p>We are starting with a service focus around Batticaloa, Kalmunai and Akkaraipattu.</p>
            </article>
            <article className="about-why-card">
              <span className="about-why-index" aria-hidden="true">03</span>
              <h3>Trusted partnerships</h3>
              <p>Driver partners are reviewed before approval, helping us build a network with care and accountability.</p>
            </article>
          </div>
        </section>

        <section className="founder-message" aria-labelledby="founder-message-title">
          <figure className="founder-portrait">
            <div className="founder-portrait-frame">
              <Image
                src="/images/founder.png"
                alt="Suhunathas Shuju, Founder and CEO of CeylonGo"
                fill
                sizes="(max-width: 820px) 100vw, 42vw"
                className="founder-portrait-image"
              />
            </div>
            <figcaption className="founder-portrait-caption">
              <strong>Suhunathas Shuju</strong>
              <span>Founder &amp; CEO · CEYLONGO</span>
            </figcaption>
          </figure>
          <div className="founder-message-copy">
            <span className="founder-quote-mark" aria-hidden="true">“</span>
            <p className="eyebrow">A note from our founder</p>
            <h2 id="founder-message-title">A message from our Founder &amp; CEO</h2>
            <p>
              CEYLONGO began with a simple vision: to make airport transportation easier and more convenient for people
              across Sri Lanka.
            </p>
            <p>
              I believe every journey should begin with confidence and peace of mind. Through CeylonGo, my goal is to
              create a simple and accessible platform that connects customers with reliable driver partners.
            </p>
            <p>
              This is just the beginning of our journey. We are committed to growing step by step, improving our
              services and building something valuable for the people we serve.
            </p>
            <p>Thank you for being part of the CeylonGo journey.</p>
            <div className="founder-signature">
              <span className="founder-signature-line" aria-hidden="true" />
              <p>
                <strong>Suhunathas Shuju</strong>
                <span>Founder &amp; CEO – CEYLONGO</span>
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
