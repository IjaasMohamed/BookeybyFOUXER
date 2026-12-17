import {Required} from "@/i18n/provider";
import {Editorial} from "@/components/editorial";
import { ArrowDownRight, MapPin } from "lucide-react";
import { VenueDirectory } from "@/components/venue-directory";
import { SearchForm } from "@/components/search-form";
import { BrandLoading } from "@/components/brand-loading";
import { PressFeedback } from "@/components/press-feedback";

import {social} from "@/lib/public-index";
import {company,companyDescription} from "@/config/company";

export function generateMetadata(){return social("/",company.brandName,companyDescription);}

export default function Home() {
  return <>
    <link rel="preload" as="image" type="image/avif" media="(max-width: 720px)" href="/images/floodlight-five-mobile.avif" fetchPriority="high" />
    <link rel="preload" as="image" media="(min-width: 721px)" href="/images/floodlight-five.webp" fetchPriority="high" />
    <main id="main" tabIndex={-1} className="frame">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><MapPin size={15} aria-hidden="true" /><Required en={"Sri Lanka"}/></p>
          <h1 id="hero-title"><Required en={"Find your"}/><br /><em><Required en={"next game."}/></em></h1>
          <p className="intro"><Required en={"Search by city and sport to find a place to play."}/></p>
          <SearchForm home />
          <PressFeedback><a href="#venues" className="discovery-link"><Required en={"Explore venues"}/> <ArrowDownRight size={18} aria-hidden="true" /></a></PressFeedback>
        </div>
        <figure className="feature">
          <BrandLoading />
          <picture>
            <source media="(max-width: 720px)" type="image/avif" srcSet="/images/floodlight-five-mobile.avif" />
            <img src="/images/floodlight-five.webp" width="880" height="495" decoding="sync" fetchPriority="high"
              alt="Floodlights illuminate a five-a-side pitch beneath palms at dusk." />
          </picture>
          <figcaption><span className="feature-kicker"><i aria-hidden="true" /><Required en={"DEMO · Featured court"}/></span>
            <strong>Floodlight Five</strong><span className="feature-city"><MapPin size={13} aria-hidden="true" />Colombo · Futsal</span></figcaption>
        </figure>
      </section>
      <Editorial />
      <VenueDirectory />
    </main>
  </>;
}
