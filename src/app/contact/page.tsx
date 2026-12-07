import { CompanyLinks } from "@/components/public-shell";
import { company } from "@/config/company";

export const metadata = { title: "Contact · " + company.brandName };

export default function Contact() {
  return <main id="main" tabIndex={-1} className="frame information">
    <h1>Contact {company.name}</h1>
    <p>For help with {company.product} or a business enquiry, reach the team here.</p>
    <CompanyLinks />
  </main>;
}
