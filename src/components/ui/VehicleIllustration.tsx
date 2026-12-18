export function VehicleIllustration({ slug, name }: { slug?: string; name: string }) {
  const key = (slug || name).toLowerCase();

  if (key.includes("mini-bus") || key.includes("bus")) {
    return (
      <svg viewBox="0 0 88 46" className="veh-svg" aria-hidden="true">
        <rect x="6" y="10" width="74" height="24" rx="6" fill="#0B1B33" />
        <rect x="12" y="14" width="12" height="9" rx="2" fill="#14C8BA" />
        <rect x="27" y="14" width="12" height="9" rx="2" fill="#14C8BA" />
        <rect x="42" y="14" width="12" height="9" rx="2" fill="#14C8BA" />
        <rect x="57" y="14" width="17" height="10" rx="2" fill="#FBF7EE" />
        <circle cx="22" cy="36" r="6" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
        <circle cx="64" cy="36" r="6" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
      </svg>
    );
  }

  if (key.includes("mini-van") || key.includes("minivan") || key.includes("van")) {
    const isMini = key.includes("mini");
    return (
      <svg viewBox="0 0 88 46" className="veh-svg" aria-hidden="true">
        <path
          d={isMini ? "M12 34V18l9-8h34l14 10v14H12Z" : "M8 34V14l6-4h48l14 12v12H8Z"}
          fill="#0B1B33"
        />
        <rect x="18" y="15" width="14" height="8" rx="2" fill="#14C8BA" />
        <rect x="35" y="15" width="14" height="8" rx="2" fill="#14C8BA" />
        <path d="M52 15h10l7 8H52v-8Z" fill="#FBF7EE" />
        <circle cx="24" cy="35" r="6" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
        <circle cx="64" cy="35" r="6" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
      </svg>
    );
  }

  if (key.includes("suv")) {
    return (
      <svg viewBox="0 0 88 46" className="veh-svg" aria-hidden="true">
        <path d="M10 33v-9l8-2 10-10h28l12 10 8 2v9H10Z" fill="#0B1B33" />
        <path d="M29 14h13v8H22l7-8Z" fill="#14C8BA" />
        <path d="M45 14h10l8 8H45v-8Z" fill="#FBF7EE" />
        <circle cx="24" cy="35" r="6.5" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
        <circle cx="64" cy="35" r="6.5" fill="#FF6B57" stroke="#FBF7EE" strokeWidth="2" />
      </svg>
    );
  }

  // Car / Luxury sedan
  const isLux = key.includes("lux");
  return (
    <svg viewBox="0 0 88 46" className="veh-svg" aria-hidden="true">
      <path d="M10 34v-7l9-3 11-11h24l12 10 10 3v8H10Z" fill={isLux ? "#13294B" : "#0B1B33"} />
      <path d="M31 16h12v8H23l8-8Z" fill="#14C8BA" />
      <path d="M46 16h8l9 8H46v-8Z" fill="#FBF7EE" />
      <circle cx="25" cy="35" r="6" fill={isLux ? "#14C8BA" : "#FF6B57"} stroke="#FBF7EE" strokeWidth="2" />
      <circle cx="63" cy="35" r="6" fill={isLux ? "#14C8BA" : "#FF6B57"} stroke="#FBF7EE" strokeWidth="2" />
    </svg>
  );
}
