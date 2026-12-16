import { Header } from "./Header";
import { Hero } from "./Hero";
import { Airport, BookingCta, Destinations, Faq, Footer, HowItWorks, Reviews, Vehicles, WhyUs } from "./Sections";

export function HomePage() {
  return (
    <>
      <Header />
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
