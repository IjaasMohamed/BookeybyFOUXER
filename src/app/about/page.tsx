import { company } from "@/config/company";

export const metadata = { title: "About · " + company.brandName };

export default function About() {
  return <main id="main" tabIndex={-1} className="frame information">
    <h1>About {company.product}</h1>
    <p><a href={company.website}>{company.product} is built by {company.name}</a>.</p>
    <p>The discovery demo brings together fictional futsal courts and gaming centres in five Sri Lankan cities.</p>
  </main>;
}
