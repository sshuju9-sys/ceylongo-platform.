export function AccountNav({ active }: { active: "trips" | "profile" }) {
  return (
    <nav className="subnav" aria-label="Account">
      <a href="/account" className={active === "trips" ? "active" : ""}>
        My trips
      </a>
      <a href="/account/profile" className={active === "profile" ? "active" : ""}>
        Profile
      </a>
      <a href="/book" className="subnav-cta">
        + New booking
      </a>
    </nav>
  );
}

export function AdminNav({ active }: { active: "overview" | "bookings" | "locations" | "fleet" | "fares" | "customers" | "applications" }) {
  return (
    <nav className="subnav" aria-label="Admin">
      <a href="/admin" className={active === "overview" ? "active" : ""}>
        Overview
      </a>
      <a href="/admin/bookings" className={active === "bookings" ? "active" : ""}>
        Bookings
      </a>
      <a href="/admin/locations" className={active === "locations" ? "active" : ""}>
        Locations
      </a>
      <a href="/admin/fleet" className={active === "fleet" ? "active" : ""}>
        Fleet &amp; Settings
      </a>
      <a href="/admin/fares" className={active === "fares" ? "active" : ""}>
        Fare settings
      </a>
      <a href="/admin/driver-applications" className={active === "applications" ? "active" : ""}>
        Driver applications
      </a>
      <a href="/admin/customers" className={active === "customers" ? "active" : ""}>
        Customers
      </a>
    </nav>
  );
}
