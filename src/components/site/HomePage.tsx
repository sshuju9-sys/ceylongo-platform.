import { Header, type HeaderUser } from "./Header";
import { Hero } from "./Hero";
import { Airport, BookingCta, Destinations, Faq, Footer, HowItWorks, Reviews, Vehicles, WhyUs } from "./Sections";

export function HomePage({ user = null }: { user?: HeaderUser | null }) {
  return (
    <>
      <Header user={user} />
      <main>
        <Hero />
        <Airport />
        <Destinations />
        <Vehicles />
        <HowItWorks />
        <WhyUs />
        <Reviews />
        <Faq />
        <BookingCta />
      </main>
      <Footer />
    </>
  );
}
