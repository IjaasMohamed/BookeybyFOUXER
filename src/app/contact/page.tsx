import {Copy,Required} from "@/i18n/provider";
import { CompanyLinks } from "@/components/public-shell";
import { company } from "@/config/company";

import {social} from "@/lib/public-index";
export function generateMetadata(){return {title:"Contact · "+company.brandName,...social("/contact","Contact · "+company.brandName)};}

export default function Contact() {
  return <main id="main" tabIndex={-1} className="frame information">
    <h1><Required en={"Contact"}/> {company.name}</h1>
    <p>For help with {company.product} <Copy en={"or a business enquiry, reach the team here."}/></p>
    <CompanyLinks />
  </main>;
}
