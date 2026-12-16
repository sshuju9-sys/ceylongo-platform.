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
        <text x="112" y="386">AIRPORT</text>
      </g>
      <g>
        <circle cx="190" cy="190" r="9" fill="#14C8BA" />
        <text x="208" y="196">STOP</text>
      </g>
      <g>
        <circle cx="392" cy="70" r="11" fill="#FBF7EE" />
        <circle cx="392" cy="70" r="22" fill="#FBF7EE" opacity=".18" />
        <text x="300" y="46">DESTINATION</text>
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
              Transport across Sri Lanka
            </p>
            <h1 style={{ marginTop: 14 }}>
              Your Journey, <span>Our Destination.</span>
            </h1>
            <p className="hero-sub">
              Book reliable transportation for airport transfers, city rides and long-distance journeys across Sri Lanka.
            </p>
            <div className="hero-cta">
              <a href="/book" className="btn btn-coral">
                Book Your Ride
              </a>
              <a href="/driver/register" className="btn btn-ghost">
                Become a Driver
              </a>
            </div>
          </div>
          <RouteArt />
        </div>
      </section>

      <div className="container search-wrap">
        <form className="search" action="/book" method="get" aria-label="Start a booking">
          <p className="search-title">Plan your trip</p>
          <div className="search-grid">
            <div className="field span2">
              <label htmlFor="type">Trip type</label>
              <select id="type" name="type" defaultValue="airport_pickup">
                {bookingTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field span2">
              <label htmlFor="pickup">Pickup</label>
              <input id="pickup" name="pickup" type="text" placeholder="e.g. Bandaranaike Airport" required />
            </div>
            <div className="field span2">
              <label htmlFor="dest">Destination</label>
              <input id="dest" name="destination" type="text" placeholder="e.g. Kandy" required />
            </div>
            <div className="field">
              <label htmlFor="date">Date</label>
              <input id="date" name="date" type="date" required />
            </div>
            <div className="field">
              <label htmlFor="time">Time</label>
              <input id="time" name="time" type="time" required />
            </div>
            <div className="field">
              <label htmlFor="pax">Passengers</label>
              <input id="pax" name="passengers" type="number" min={1} max={40} defaultValue={2} required />
            </div>
            <div className="field btn-wrap span2">
              <button type="submit" className="btn btn-coral">
                See estimate &amp; book
              </button>
            </div>
          </div>
          <p className="search-note">Location autocomplete and live distance-based estimates arrive with the maps integration.</p>
        </form>
      </div>
    </>
  );
}
