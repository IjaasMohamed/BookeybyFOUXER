import {company} from "@/config/company";
import {Required} from "@/i18n/provider";
import {bookingQuery} from "@/lib/booking/gateway";

type Notices=Record<string,{version:number;body:string}>;
export default async function Legal(){
 const notices=await bookingQuery<Notices>("notices",[]).catch(()=>null);
 return <main id="main" tabIndex={-1} className="frame information">
  <h1><Required en="Policies"/></h1>
  <p>{company.brandName} · <a href={company.mailto}>{company.email}</a></p>
  <p><a href="/account"><Required en="Privacy & updates"/></a></p>
  {!notices?<p role="alert"><Required en="Policies unavailable"/></p>:
   Object.entries({privacy:<Required en="Privacy"/>,booking:<Required en="Booking terms"/>,
    merchant:<Required en="Merchant terms"/>,cookies:<Required en="Cookies"/>}).map(([kind,label])=>
     <section key={kind} id={kind}><h2>{label}</h2>
      {notices[kind]?<p lang="en">v{notices[kind].version} · {notices[kind].body}</p>:<p><Required en="Awaiting approval"/></p>}
     </section>)}
 </main>;
}
