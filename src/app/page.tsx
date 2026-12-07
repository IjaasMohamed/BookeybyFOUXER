import { ArrowDownRight, MapPin, Moon, Sun, Ticket } from "lucide-react";
import { VenueDirectory } from "@/components/venue-directory";
import { buttonVariants } from "@/components/ui/primitives";
import { PressFeedback } from "@/components/press-feedback";

export default function Home() {
  return <>
    <link rel="preload" as="image" type="image/avif" media="(max-width: 720px)" href="/images/floodlight-five-mobile.avif" fetchPriority="high" />
    <link rel="preload" as="image" media="(min-width: 721px)" href="/images/floodlight-five.webp" fetchPriority="high" />
    <a className="skip" href="#main">Skip to content</a>
    <header className="masthead"><div className="frame masthead-inner">
      <a href="#main" className="brand">
        <span className="brand-icon"><Ticket size={24} strokeWidth={2.6} aria-hidden="true" /></span>
        <span className="wordmark">Bookey{" "}<span>by FOUXER</span></span>
      </a>
      <nav aria-label="Main navigation">
        <a href="#venues" className="nav-link">Venues</a>
        <label className="theme-control">
          <input type="checkbox" id="light-theme" aria-label="Light theme" />
          <span><Sun className="sun" size={18} aria-hidden="true" /><Moon className="moon" size={18} aria-hidden="true" /></span>
        </label>
      </nav>
    </div></header>
    <main id="main" tabIndex={-1} className="frame">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><MapPin size={15} aria-hidden="true" />Sri Lanka</p>
          <h1 id="hero-title">Find your<br /><em>next game.</em></h1>
          <p className="intro">Discover futsal courts and gaming lounges from Colombo to Jaffna. Explore five places to play across Sri Lanka.</p>
          <PressFeedback><a href="#venues" className={buttonVariants()}>Explore venues <ArrowDownRight size={18} aria-hidden="true" /></a></PressFeedback>
        </div>
        <figure className="feature">
          <picture>
            <source media="(max-width: 720px)" type="image/avif" srcSet="/images/floodlight-five-mobile.avif" />
            <img src="/images/floodlight-five.webp" width="880" height="495" fetchPriority="high"
              alt="Floodlights illuminate a five-a-side pitch beneath palms at dusk." />
          </picture>
          <figcaption><span className="feature-kicker"><i aria-hidden="true" />Featured court</span>
            <strong>Floodlight Five</strong><span className="feature-city"><MapPin size={13} aria-hidden="true" />Colombo · Futsal</span></figcaption>
        </figure>
      </section>
      <VenueDirectory />
    </main>
    <footer className="frame"><span>Bookey <span className="footer-by">by FOUXER</span></span><span>Sri Lanka · Asia/Colombo</span></footer>
  </>;
}
