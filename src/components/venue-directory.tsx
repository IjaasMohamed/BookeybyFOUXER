import {Required} from "@/i18n/provider";
import Link from "next/link";
import {Recent} from "./find-controls";
import { SearchForm } from "./search-form";

export const demoPath = "/search?source=demo&destination=Colombo&sport=futsal";

export function VenueDirectory() {
  return <section id="venues" className="directory" aria-labelledby="directory-title" tabIndex={-1}>
    <h2 id="directory-title"><Required en={"Find a place to play"}/></h2>
    <SearchForm /><Recent/>
    <Link className="discovery-link" href={demoPath} prefetch={false}><Required en={"Explore demo inventory"}/></Link>
  </section>;
}
