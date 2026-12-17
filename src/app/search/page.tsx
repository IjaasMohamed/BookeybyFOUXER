import {Copy,Matches,Required} from "@/i18n/provider";
import {SportScene} from "@/components/sport-scene";
import Link from "next/link";
import {DiscoveryClosures} from "@/components/public-closures";
import { MapPin } from "lucide-react";
import { SearchForm } from "@/components/search-form";
import { demoPath } from "@/components/venue-directory";
import { demoSearch, type Unit } from "@/lib/discovery";
import { publicSearch } from "@/lib/discovery-server";
import {missingDateCriteria,query,type Listing} from "@/lib/find";
import {PublicAccount} from "@/components/public-account";
import {Results} from "@/components/discover";
import {bookingQuery} from "@/lib/booking/gateway";
import sports from "@/data/sports.json";

type Params = Record<string, string | string[] | undefined>;

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const destination = typeof params.destination === "string" ? params.destination.trim() : "";
  const sport = typeof params.sport === "string" ? params.sport : "";
  const demo = params.source === "demo";
  const invalid = Object.values(params).some(Array.isArray) || destination.length > 160 ||
    (sport !== "" && !Object.hasOwn(sports, sport)) || (params.source !== undefined && !demo);
  if(!demo&&!invalid&&(process.env.BOOKEY_BOOKING_DATABASE_URL||params.day||params.at)){
    const parsed=query.safeParse(params);
    const recovery=parsed.success?undefined:missingDateCriteria(params);
    const items=parsed.success&&process.env.BOOKEY_BOOKING_DATABASE_URL?await bookingQuery<Listing[]>("discovery",[parsed.data]).catch(()=>null):null;
    return <main id="main" tabIndex={-1} className="frame information discovery">
      <h1><Required en="Find a place to play"/></h1>
      {!items&&<SearchForm destination={destination} sport={sport} criteria={parsed.data??recovery}/>}
      {recovery?null:!parsed.success?<p role="alert"><Copy en="Check the date, time, price range and party. Teams cannot exceed players."/></p>:
       items?<PublicAccount enabled={!!process.env.BOOKEY_CUSTOMER_AUTH}><Results c={parsed.data} rows={items}/></PublicAccount>:<p role="status"><Required en="Live inventory is unavailable. Please try your search again."/></p>}
    </main>;
  }
  let units: Unit[] = [];
  let unavailable = false;
  if (!invalid) {
    try {
      units = demo ? demoSearch({ destination, sport }) : await publicSearch({ destination, sport });
    } catch {
      unavailable = true;
    }
  }
  return <main id="main" tabIndex={-1} className="frame information discovery">
    <h1><Required en={"Find a place to play"}/></h1>
    {demo && <p className="demo-note"><strong>DEMO</strong> <Copy en={"· These venues and units are fictional."}/></p>}
    <SearchForm destination={destination} sport={sport} demo={demo} />
    {invalid ? <p role="status"><Copy en={"Check your search. Enter one city and choose a sport from the list."}/></p>
      : unavailable ? <p role="status"><Required en={"Live inventory is unavailable. Please try your search again."}/></p>
      : units.length === 0 ? <p role="status"><Required en={"No matching units. Try another city or choose all sports."}/></p>
      : <section aria-labelledby="results-title"><h2 id="results-title"><Matches count={units.length}/></h2>
        {!demo&&<DiscoveryClosures resources={units.map(u=>u.resource_id)}/>}
        <ul className="unit-list">{units.map(u => <li className="card" key={u.resource_id}>
          <div className="unit-city"><MapPin size={15} aria-hidden="true" />{u.city}{u.is_demo && " · DEMO"}</div>
          <SportScene id={u.sport_id}/>
          <h3>{u.venue}</h3><p>{u.unit} · {u.sport_label ?? "Sport not specified"}</p>
          {!demo && <div className="discovery-actions">
            <Link className="discovery-link" prefetch={false} href={"/venue/"+u.resource_id}><Required en={"View venue details"}/></Link>
            <Link className="discovery-link" prefetch={false} href={"/reserve?resource="+u.resource_id}><Required en={"Choose a slot"}/></Link>
          </div>}
          {demo && u.sample && <details className="sample-details"><summary><Copy en={"Sample rate and format"}/></summary>
            <p>{u.sample.format}</p><p>{u.sample.rate} / hour</p></details>}
        </li>)}</ul></section>}
    <Link className="discovery-link" href={demo ? "/search" : demoPath} prefetch={false}>{demo ? "Search live inventory" : "Explore demo inventory"}</Link>
  </main>;
}
