import { WhatsAppContact } from "./WhatsAppContact";

export function Logo() {
  return (
    <a href="/" className="logo" aria-label="CeylonGo home">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <circle cx="17" cy="17" r="16" fill="#14C8BA" />
        <path d="M17 7a6 6 0 0 0-6 6c0 4.5 6 11 6 11s6-6.5 6-11a6 6 0 0 0-6-6Z" fill="#0B1B33" />
        <circle cx="17" cy="13" r="2.3" fill="#FBF7EE" />
        <path d="M6 27c5-3 8 1 12-1s7-1 10-3" stroke="#FF6B57" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      <span>
        Ceylon<em>Go</em>
      </span>
    </a>
  );
}

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#destinations", label: "Service area" },
  { href: "/#vehicles", label: "Vehicles" },
  { href: "/track", label: "Track booking" },
];

export interface HeaderUser {
  name: string;
  isAdmin: boolean;
}

export function Header({ user = null }: { user?: HeaderUser | null }) {
  return (
    <header className="site-header">
      <nav className="container nav" aria-label="Main">
        <Logo />
        {/* CSS-only mobile menu: works without client JavaScript */}
        <input type="checkbox" id="nav-toggle" className="nav-toggle" aria-label="Toggle menu" />
        <label htmlFor="nav-toggle" className="nav-burger" aria-hidden="true">
          <span />
        </label>
        <div className="nav-links">
          {links.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
          <WhatsAppContact variant="header" />
          {user?.isAdmin && (
            <>
              <a href="/admin">Admin</a>
              <form action="/auth/logout" method="post" className="nav-form">
                <button type="submit" className="nav-link-btn">
                  Log out
                </button>
              </form>
            </>
          )}
          <a href="/book" className="btn btn-coral">
            Book your ride
          </a>
        </div>
      </nav>
    </header>
  );
}
