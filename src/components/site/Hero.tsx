import { bookingTypes } from "@/lib/content";

function RouteArt() {
  return (
    <svg className="route-art" viewBox="0 0 460 460" role="img" aria-label="Illustration of a journey route between destinations">
      <circle className="ring" cx="230" cy="230" r="215" />
      <circle className="ring" cx="230" cy="230" r="160" />
      <circle className="ring" cx="230" cy="230" r="105" />
      <path className="path" d="M92 380 C 40 280, 150 250, 190 190 S 300 150, 330 90 S 380 60, 392 70" />
      <g>
        <circle cx="92" cy="380" r="11" fill="#FF6B57" />
        <circle cx="92" cy="380" r="22" fill="#FF6B57" opacity=".2" />
        <text x="112" y="386">BATTICALOA</text>
      </g>
      <g>
        <circle cx="190" cy="190" r="9" fill="#14C8BA" />
        <text x="208" y="196">KALMUNAI</text>
      </g>
      <g>
        <circle cx="392" cy="70" r="11" fill="#FBF7EE" />
        <circle cx="392" cy="70" r="22" fill="#FBF7EE" opacity=".18" />
        <text x="280" y="46">AKKARAIPATTU</text>
      </g>
    </svg>
  );
}

export function Hero() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow" style={{ color: "var(--teal)" }}>
              Batticaloa – Akkaraipattu &amp; Sri Lanka Airports
            </p>
            <h1 style={{ marginTop: 14 }}>
              Your Journey, <span>Our Destination.</span>
            </h1>
            <p className="hero-sub">
              Simple airport pickups, airport drops, and local village-to-town travel across the Batticaloa to Akkaraipattu corridor. No account needed.
            </p>
            <div className="hero-cta">
              <a href="/book" className="btn btn-coral">
                Book Your Ride
              </a>
              <a href="/track" className="btn btn-ghost">
                Track Booking
              </a>
            </div>
          </div>
          <RouteArt />
        </div>
      </section>

      <div className="container search-wrap">
        <form className="search" action="/book" method="get" aria-label="Start a booking">
          <p className="search-title">Quick start a booking (no login needed)</p>
          <div className="search-grid">
            <div className="field span2">
              <label htmlFor="type">Booking type</label>
              <select id="type" name="type" defaultValue="airport_pickup">
                {bookingTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field span2">
              <label htmlFor="pickup">Pickup town or village</label>
              <input id="pickup" name="pickup" type="text" placeholder="e.g. Kallady, Kaluwanchikudy" />
            </div>
            <div className="field span2">
              <label htmlFor="dest">Destination town or village</label>
              <input id="dest" name="destination" type="text" placeholder="e.g. Kalmunai, Akkaraipattu" />
            </div>
            <div className="field">
              <label htmlFor="date">Date</label>
              <input id="date" name="date" type="date" />
            </div>
            <div className="field">
              <label htmlFor="time">Time</label>
              <input id="time" name="time" type="time" />
            </div>
            <div className="field">
              <label htmlFor="pax">Passengers</label>
              <input id="pax" name="passengers" type="number" min={1} max={40} defaultValue={2} />
            </div>
            <div className="field btn-wrap span2">
              <button type="submit" className="btn btn-coral">
                Continue to book
              </button>
            </div>
          </div>
          <p className="search-note">Supports English &amp; தமிழ் search for 88 verified towns, suburbs, and villages from Batticaloa to Akkaraipattu.</p>
        </form>
      </div>
    </>
  );
}
