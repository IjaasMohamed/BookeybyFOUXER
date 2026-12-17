import {Copy,Required} from "@/i18n/provider";
import { company } from "@/config/company";

import {social} from "@/lib/public-index";
export function generateMetadata(){return {title:"About · "+company.brandName,...social("/about","About · "+company.brandName)};}

export default function About() {
  return <main id="main" tabIndex={-1} className="frame information">
    <h1><Required en={"About"}/> {company.product}</h1>
    <p><a href={company.website}>{company.product} is built by {company.name}</a>.</p>
    <p><Copy en={"The discovery demo brings together fictional futsal courts and gaming centres in five Sri Lankan cities."}/></p>
  </main>;
}
