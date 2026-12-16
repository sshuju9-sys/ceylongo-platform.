// Phase 1 marketing copy. In Phase 4 the editable parts (FAQs, destinations,
// vehicle categories, banners) move to the database and are managed by admins.
// No prices, availability figures or customer reviews are hardcoded here.

export const bookingTypes = [
  { value: "airport_pickup", label: "Airport pickup" },
  { value: "airport_drop", label: "Airport drop" },
  { value: "city_to_city", label: "City to city" },
  { value: "local", label: "Local transport" },
  { value: "custom", label: "Custom trip" },
] as const;

export const destinations = [
  { name: "Colombo", tag: "Capital & business hub", tone: "t1" },
  { name: "Kandy", tag: "Hill country gateway", tone: "t2" },
  { name: "Galle", tag: "Fort & southern coast", tone: "t3" },
  { name: "Ella", tag: "Tea trails & train views", tone: "t4" },
  { name: "Sigiriya", tag: "Cultural triangle", tone: "t5" },
  { name: "Nuwara Eliya", tag: "Cool-climate highlands", tone: "t6" },
] as const;

export const vehicleCategories = [
  { name: "Cars", seats: "Up to 3 passengers", luggage: "2 suitcases", blurb: "Efficient and comfortable for solo travellers and couples." },
  { name: "Vans", seats: "Up to 8 passengers", luggage: "6 suitcases", blurb: "Space for families and groups with plenty of luggage." },
  { name: "SUVs", seats: "Up to 5 passengers", luggage: "4 suitcases", blurb: "Higher ground clearance for hill roads and longer journeys." },
  { name: "Mini buses", seats: "Up to 20 passengers", luggage: "Group luggage", blurb: "Weddings, tours and corporate groups travelling together." },
  { name: "Luxury", seats: "Up to 3 passengers", luggage: "2 suitcases", blurb: "Premium vehicles for executive and special occasions." },
] as const;

export const steps = [
  { title: "Tell us your trip", body: "Choose pickup, destination, date, time and passengers." },
  { title: "Pick a vehicle", body: "See an estimated fare for each category before you confirm." },
  { title: "We assign a driver", body: "An approved driver is matched and confirms your booking." },
  { title: "Ride and relax", body: "Track your booking status from submitted to completed." },
] as const;

export const reasons = [
  { title: "Verified drivers", body: "Every driver is reviewed by our team, with licence and vehicle documents checked, before receiving requests." },
  { title: "Clear estimates", body: "Fares are calculated from published rates for your route and vehicle, so you know the estimate up front." },
  { title: "Island-wide coverage", body: "Airport transfers, city rides and long-distance journeys from one booking." },
  { title: "Booking you can follow", body: "Each booking moves through clear stages, and you are updated at every change." },
] as const;

export const faqs = [
  { q: "How do I book a ride?", a: "Enter your pickup, destination, date and time, choose a vehicle category, and confirm your contact details. You will receive a booking reference." },
  { q: "Is the price shown final?", a: "You see an estimate based on distance, vehicle category and any applicable charges. The final fare is confirmed with your booking." },
  { q: "Can I cancel a booking?", a: "Yes. Cancellation rules are shown before you confirm and in your account, and depend on how close the trip is." },
  { q: "How do you choose drivers?", a: "Only approved, active drivers whose vehicles match your category can receive your request." },
  { q: "Can I pay in cash?", a: "Cash is supported. Online payment will be offered when a payment provider is connected." },
  { q: "I want to drive with CeylonGo. What do I need?", a: "Register as a driver with your licence and vehicle details. Our team reviews every application before approval." },
] as const;

export const footerLinks = {
  Company: [
    { label: "How it works", href: "/#how" },
    { label: "Destinations", href: "/#destinations" },
    { label: "FAQ", href: "/#faq" },
  ],
  Travel: [
    { label: "Book a ride", href: "/book" },
    { label: "Airport transfers", href: "/#airport" },
    { label: "Vehicles", href: "/#vehicles" },
  ],
} as const;
