import { destinations, faqs, footerLinks, reasons, steps, vehicleCategories } from "@/lib/content";
import { Logo } from "./Header";

const arrow = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

export function Airport() {
  return (
    <section id="airport" className="section" style={{ paddingBottom: 0 }}>
      <div className="container">
        <div className="airport">
          <div style={{ position: "relative", zIndex: 1 }}>
            <p className="eyebrow" style={{ color: "var(--teal)" }}>
              Airport transfers
            </p>
            <h2>Land. Walk out. Your ride is ready.</h2>
            <p>
              Pre-book pickups and drops for Bandaranaike International Airport and onward to any city in Sri Lanka. Share your flight details when you book so the driver can plan for your arrival.
            </p>
            <div className="actions">
              <a href="/book?type=airport_pickup" className="btn btn-coral">
                Book airport pickup
              </a>
              <a href="/book?type=airport_drop" className="btn btn-ghost">
                Book airport drop
              </a>
            </div>
          </div>
          <ul>
            <li>Airport pickup <small>Arrivals</small></li>
            <li>Airport drop <small>Departures</small></li>
            <li>Airport to any city <small>Island-wide</small></li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Destinations() {
  return (
    <section id="destinations" className="section">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Popular destinations</p>
          <h2>Where will the road take you?</h2>
          <p>Choose a destination to start a booking with it pre-filled.</p>
        </div>
        <div className="dest-grid">
          {destinations.map((d) => (
            <a key={d.name} href={`/book?destination=${encodeURIComponent(d.name)}`} className={`dest ${d.tone}`} aria-label={`Book a ride to ${d.name}`}>
              <span className="go">{arrow}</span>
              <h3>{d.name}</h3>
              <span>{d.tag}</span>
            </a>
          ))}
        </div>
        <p className="demo-note">Placeholder artwork. Destination photography will be managed from the admin content module.</p>
      </div>
    </section>
  );
}

const carIcon = (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 16V11l2-5h10l2 5v5M3 16h18M7 19v-3M17 19v-3" />
    <circle cx="8" cy="13" r=".6" />
    <circle cx="16" cy="13" r=".6" />
  </svg>
);

export function Vehicles() {
  return (
    <section id="vehicles" className="section" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Vehicle categories</p>
          <h2>The right vehicle for every journey.</h2>
          <p>Estimated fares are calculated from current rates when you enter your route. Availability is confirmed when your booking is assigned.</p>
        </div>
        <div className="veh-grid">
          {vehicleCategories.map((v) => (
            <article key={v.name} className="veh">
              <div className="icon">{carIcon}</div>
              <h3>{v.name}</h3>
              <p>{v.blurb}</p>
              <dl>
                <dt>Passengers</dt>
                <dd>{v.seats}</dd>
                <dt>Luggage</dt>
                <dd>{v.luggage}</dd>
              </dl>
              <span className="pill">Estimate at booking</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HowItWorks() {
  return (
    <section id="how" className="section how">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">How CeylonGo works</p>
          <h2>From request to arrival in four steps.</h2>
        </div>
        <ol className="steps" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {steps.map((s) => (
            <li key={s.title} className="step">
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const check = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12 4.5 4.5L19 7" />
  </svg>
);

export function WhyUs() {
  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Why choose CeylonGo</p>
          <h2>Built around trust, clarity and care.</h2>
        </div>
        <div className="why-grid">
          {reasons.map((r) => (
            <div key={r.title} className="why">
              <div className="dot">{check}</div>
              <div>
                <h3>{r.title}</h3>
                <p>{r.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Reviews() {
  return (
    <section className="section reviews">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Customer reviews</p>
          <h2>Real riders. Real words.</h2>
          <p>Reviews are collected after completed trips and shown here once they exist. We do not publish made-up testimonials.</p>
        </div>
        <div className="empty">
          <strong>No reviews yet</strong>
          Be among the first to ride with CeylonGo and share your experience.
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section id="faq" className="section">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">FAQ</p>
          <h2>Questions, answered.</h2>
        </div>
        <div className="faq">
          {faqs.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function BookingCta() {
  return (
    <section className="container" style={{ paddingBottom: 0 }}>
      <div className="cta">
        <h2>Ready when you are. Book your Sri Lankan journey today.</h2>
        <a href="/book" className="btn">
          Book Your Ride
        </a>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p style={{ marginTop: 14, maxWidth: 320 }}>Your Journey, Our Destination. Airport transfers, city rides and long-distance travel across Sri Lanka.</p>
          </div>
          {Object.entries(footerLinks).map(([title, links]) => (
            <div key={title}>
              <h4>{title}</h4>
              <ul>
                {links.map((l) => (
                  <li key={l.label}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="footer-bottom">
          <span>&copy; {new Date().getFullYear()} CeylonGo. All rights reserved.</span>
          <a href="/driver/register">Drive with us</a>
        </div>
      </div>
    </footer>
  );
}
