// Customer-facing copy and service corridor overview.

export const bookingTypes = [
  { value: "airport_pickup", label: "Airport Pickup" },
  { value: "airport_drop", label: "Airport Drop" },
  { value: "local", label: "Local Travel" },
] as const;

export const destinations = [
  { name: "Batticaloa Town", tag: "Manmunai North · Main route", tone: "t1" },
  { name: "Kattankudy", tag: "Kattankudy · Main route", tone: "t2" },
  { name: "Arayampathy", tag: "Manmunai Pattu · Main route", tone: "t3" },
  { name: "Kaluwanchikudy", tag: "Manmunai South & Eruvil · Main route", tone: "t4" },
  { name: "Kalmunai", tag: "Ampara District · Main route", tone: "t5" },
  { name: "Akkaraipattu", tag: "Akkaraipattu · Main route", tone: "t6" },
] as const;

export const vehicleCategories = [
  { slug: "cars", name: "Car", seats: "Up to 3 passengers", luggage: "2 suitcases", blurb: "Efficient and comfortable for solo travellers and couples." },
  { slug: "mini-vans", name: "Mini Van", seats: "Up to 5 passengers", luggage: "4 suitcases", blurb: "Compact van for small families and village-to-town trips." },
  { slug: "vans", name: "Van", seats: "Up to 8 passengers", luggage: "6 suitcases", blurb: "Space for families and groups with plenty of luggage." },
  { slug: "suvs", name: "SUV", seats: "Up to 5 passengers", luggage: "4 suitcases", blurb: "Higher ground clearance for longer island transfers." },
  { slug: "mini-buses", name: "Mini Bus", seats: "Up to 20 passengers", luggage: "Group luggage", blurb: "Weddings, tours and group travel across the corridor." },
  { slug: "luxury", name: "Luxury", seats: "Up to 3 passengers", luggage: "2 suitcases", blurb: "Executive vehicles for special journeys." },
] as const;

export const steps = [
  { title: "Choose trip & villages", body: "Select Airport Pickup, Airport Drop, or Local Travel across Batticaloa to Akkaraipattu." },
  { title: "Pick vehicle & details", body: "Choose passenger count, vehicle category, travel date/time, and enter your name and phone." },
  { title: "Team verifies availability", body: "No account needed. Our dispatch team checks verified driver & vehicle availability before confirming." },
  { title: "Track your booking", body: "Use your CG-xxxxxx booking reference and phone number any time to follow trip status." },
] as const;

export const reasons = [
  { title: "Complete corridor coverage", body: "88 verified towns, villages, suburbs, and junctions between Batticaloa and Akkaraipattu in English and Tamil." },
  { title: "No customer account needed", body: "Book directly in seconds with just your name and phone number — no email, password, or OTP required." },
  { title: "Verified drivers & vehicles", body: "Bookings are only confirmed after our team verifies and assigns an approved driver and vehicle." },
  { title: "Simple phone tracking", body: "Check your request status from Pending Assignment through Confirmed and Completed." },
] as const;

export const faqs = [
  { q: "Do I need an account to book a ride?", a: "No. Just choose your trip type, pickup and destination, vehicle category, and enter your name and phone number." },
  { q: "Is my booking confirmed immediately when I submit?", a: "No. Every request starts as Pending Assignment. Our team verifies driver and vehicle availability and confirms your booking." },
  { q: "Which areas do you cover for Local Travel?", a: "We cover verified towns, villages, and connected settlements along the Batticaloa to Akkaraipattu corridor, including Kallady, Kattankudy, Arayampathy, Kaluwanchikudy, Onthachchimadam, Koddaikallar, Periyakallar, Maruthamunai, Kalmunai, Sainthamaruthu, Karaitivu, Nintavur, Oluvil, Addalaichenai, and Akkaraipattu." },
  { q: "Can I search locations in Tamil?", a: "Yes. Type 2 or more letters in Tamil or English on the booking page to find your town or village." },
  { q: "How do I check my booking status?", a: "Visit the Track Booking page and enter your CG-xxxxxx reference number and the phone number used when booking." },
] as const;

export const footerLinks = {
  Travel: [
    { label: "Book a ride", href: "/book" },
    { label: "Track booking", href: "/track" },
    { label: "Airport transfers", href: "/#airport" },
  ],
  Corridor: [
    { label: "Service area", href: "/#destinations" },
    { label: "Vehicles", href: "/#vehicles" },
    { label: "FAQ", href: "/#faq" },
  ],
} as const;
