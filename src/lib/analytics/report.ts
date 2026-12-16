import {formatLkrMinor} from "@/lib/pricing";

type Day={date:string;bookings:number;booked:string;collected:string;refunded:string;net:string;unpaid:string;pending:string};
type Hour=[string,number,number,number,number,number,number,number];
export type VenueRange={bookings:number;holds:number;starts:number;cancelled:number;noShows:number;completed:number;
 unclaimed:number;newCustomers:number;returning:number;top:[string,number][];sports:Record<string,number>;
 channels:Record<string,number>;days:Day[];hours:Hour[]};
type PlatformRange={issued:number;paid:number;voids:number;amount:string;received:string;balance:string;
 bookings:number;gmv:string;cohort:number;unknown:number;revocations:number};
export type Place={name:string;city:string;latitude:number|null;longitude:number|null};
type Window<T>={current:T;previous:T};
export type Projection={scope:string;asOf:string;from:string;to:string;before:string;through:string;demo:boolean}&(
 ({role:"business";snapshot:{commission:number|null}}&Window<VenueRange>)|
 ({role:"admin"|"finance";snapshot:null|{active:number;plans:number;mrr:string;month:string;places:Place[]}}&Window<PlatformRange>));
export type Section={title:string;head:string[];rows:string[][];kind?:"trend"|"hour"|"mix"|"map"};
export type Report={scope:string;stamp:string;period:string;previous:string;notes:string[];sections:Section[];
 places?:Place[];more?:boolean;insight?:string;proposal?:string};
export const unavailable="Unavailable";
const money=(n:string|bigint)=>formatLkrMinor(n).replaceAll("\u00a0"," ");
const percent=(v:bigint)=>v/100n+"."+String(v%100n).padStart(2,"0")+"%";
const ratio=(n:bigint,d:bigint)=>d>0n?(n*10000n+d/2n)/d:null;
export const occupancy=(used:number,capacity:number)=>capacity?(100*used/capacity).toFixed(2)+"%":unavailable;
const head=["Measure","Selected","Previous","Change","Relative"];
type Metric={name:string;value:bigint|null;format:(n:bigint)=>string};
const count=(name:string,n:number):Metric=>({name,value:BigInt(n),format:String});
const amount=(name:string,n:string|bigint):Metric=>({name,value:BigInt(n),format:money});
const rate=(name:string,n:number|string,d:number|string):Metric=>({name,value:ratio(BigInt(n),BigInt(d)),format:percent});
function compare(current:Metric[],prior:Metric[]):Section{
 const rows=current.map(({name,value,format},i)=>{
  const prev=prior[i].value;
  const delta=value!==null&&prev!==null?value-prev:null;
  const rel=delta!==null&&prev!==null&&prev>0n?ratio(delta<0n?-delta:delta,prev):null;
  return [name,value===null?unavailable:format(value),prev===null?unavailable:format(prev),
   delta===null?unavailable:format===percent?Number(delta)/100+" pp":format(delta),
   rel===null?unavailable:(delta!<0n?"−":"")+percent(rel)];
 });
 return {title:"Period comparison",head,rows};
}
const moneyColumns=["booked","collected","refunded","net","unpaid","pending"] as const;
const moneyLabels=["Booked value","Collections","Refunds","Net recorded","Unpaid now","Refund pending now"];
export function minutes(x:VenueRange,index:2|3|4|5|6|7){return x.hours.reduce((a,h)=>a+h[index],0);}
const duration=(name:string,value:number):Metric=>({name,value:BigInt(Math.round(value*60000000)),
 format:n=>String(Number((Number(n)/60000000).toFixed(4)))});
function business(x:VenueRange){
 const used=minutes(x,2),open=minutes(x,3);
 return [count("Bookings",x.bookings),rate("Occupancy",Math.round(used*60000000),Math.round(open*60000000)),
  ...moneyColumns.map((key,i)=>amount(moneyLabels[i],x.days.reduce((n,d)=>n+BigInt(d[key]),0n))),
  duration("Reserved minutes",used),duration("Open minutes",open),duration("Outside opening",minutes(x,4)),
  count("Live holds",x.holds),duration("Held minutes",minutes(x,5)),duration("Blocked minutes",minutes(x,6)),
  duration("Closed during opening",minutes(x,7)),count("Active starts",x.starts),
  count("Cancelled starts",x.cancelled),rate("Cancellation rate",x.cancelled,x.starts+x.cancelled),
  count("No-shows",x.noShows),rate("No-show rate",x.noShows,x.starts),
  count("Completed visits",x.completed),count("New customers",x.newCustomers),count("Returning customers",x.returning),
  count("Unclaimed visits",x.unclaimed)];
}
function platform(x:PlatformRange,admin:boolean){
 return [...(admin?[count("Bookings",x.bookings),amount("GMV",x.gmv),count("Opening cohort",x.cohort),
  count("Missing opening status",x.unknown),count("Recorded revocations",x.revocations),rate("Recorded churn",x.revocations,x.cohort)]:[]),
  count("Eligible invoices",x.issued),count("Voids excluded",x.voids),count("Paid in full",x.paid),
  amount("Issued amount",x.amount),amount("Net payments",x.received),amount("Outstanding",x.balance),
  rate("Collection rate",x.received,x.amount)];
}
export function present(p:Projection,page:number):Report{
 const stamp=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",dateStyle:"medium",timeStyle:"medium"}).format(new Date(p.asOf));
 const sections:Section[]=[], notes=["Asia/Colombo · inclusive dates. Today is a partial observation of the scheduled day. Previous covers the same number of days.",
  "Money is in LKR. Offline entries do not confirm provider settlement or bank payouts. Relative change needs a positive baseline. pp means percentage points."];
 const out:Report={scope:(p.demo&&!p.scope.startsWith("DEMO ")?"DEMO · ":"")+p.scope,period:p.from+" to "+p.to,previous:p.before+" to "+p.through,
  stamp:stamp+" · Asia/Colombo",sections,notes};
 if(p.role!=="finance")notes.push("Bookings count distinct confirmed and walk-in visits intersecting the period, including no-shows. Booked value and GMV count venue plus fee once on the start date.");
 if(p.role==="business"){
  const x=p.current;
  sections.push(compare(business(x),business(p.previous)));
  sections.push({title:"Daily money",kind:"trend",head:["Date","Bookings",...moneyLabels],
   rows:x.days.map(d=>[d.date,String(d.bookings),...moneyColumns.map(k=>money(d[k]))])});
  sections.push({title:"Occupancy by hour",kind:"hour",head:["Date","Hour","Occupancy","Reserved","Open","Outside","Held","Blocked","Closed in hours"],
   rows:x.hours.map(([date,h,used,open,...rest])=>[date,String(h).padStart(2,"0")+":00",occupancy(used,open),...[used,open,...rest].map(String)])});
  for(const [title,field] of [["Sport mix","sports"],["Booking channels","channels"]] as const){
   const keys=new Set([...Object.keys(x[field]),...Object.keys(p.previous[field])]);
   sections.push({title,kind:"mix",head:["Group","Bookings","Share","Previous bookings"],rows:[...keys].map(k=>{
    const n=x[field][k]??0;return [k,String(n),occupancy(n,x.bookings),String(p.previous[field][k]??0)];
   })});
  }
  sections.push({title:"Top customers",head:["Venue alias","Completed visits"],rows:x.top.map(([k,n])=>[k,String(n)])});
  notes.push("Collections and refunds use entry dates. Unpaid and refund pending use current balances for starts in the period, including cancellations.",
   "Reserved minutes exclude buffers. Capacity unions current listed hours per resource. Closures and blocks do not lower capacity. Zero capacity has no rate.",
   "Mix uses intersecting bookings and current sports. Desk includes walk-ins and manual bookings. Online requires recorded guest proof. Other origins are unknown.",
   "Cancellations divide cancelled starts by all active and cancelled starts. No-shows divide marked absences by active starts.",
   "Completed starts count visits. Claimed customers count once. Returning means an earlier completed visit at this venue across all resources. Unclaimed visits stay separate. Top five ranked by visits.",
   "Configured commission rate · "+(p.snapshot.commission===null?"unavailable":p.snapshot.commission+"%")+". No commission ledger or payout provider is connected.");
 }else{
  sections.push(compare(platform(p.current,p.role==="admin"),platform(p.previous,p.role==="admin")));
  notes.push("Issue date selects invoices. Current payments less reversals divided by non-void issued amount gives collection rate. Zero amounts have no rate.");
  if(p.snapshot){
   const s=p.snapshot;
   sections.unshift({title:"Current commitments",head:["Measure","At observation"],rows:[
    ["Active businesses",String(s.active)],["Monthly plans",String(s.plans)],["MRR",money(s.mrr)],["Billing month",s.month.slice(0,7)]]});
   out.places=s.places.slice(0,20);out.more=s.places.length>20;
   sections.push({title:"Venue coordinates · page "+(page+1),kind:"map",head:["Venue","City","Latitude","Longitude"],
    rows:out.places.map(v=>[v.name,v.city,String(v.latitude??"Unknown"),String(v.longitude??"Unknown")])});
   notes.push("Active is current active status. MRR sums active and past-due monthly commitments effective this billing month. Cash and future assignments are excluded.",
    "Recorded churn counts distinct revocations in the opening cohort divided by its size. Only assigned businesses with a recorded non-revoked opening status qualify. Missing history is excluded.");
  }
 }
 return out;
}
