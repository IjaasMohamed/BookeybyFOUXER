import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {Plan,type Addon} from "./plan";
import {PublicAccount} from "@/components/public-account";

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]>>}){
 const parsed=z.object({units:z.string().transform(s=>s.split(",")).pipe(z.array(z.uuid()).min(1).max(2)),
  start:z.iso.datetime({local:true}),slots:z.coerce.number().int().positive().max(48),minutes:z.coerce.number().int().positive(),
  players:z.coerce.number().int().positive().max(10000),teams:z.string().optional()}).safeParse(await searchParams);
 const criteria=parsed.success?parsed.data:undefined;
 const options=criteria?await bookingQuery<{addons:Addon[]}>("configuredAvailability",
  [criteria.units[0],criteria.start.slice(0,10),criteria.slots,criteria.players,"[]"]).catch(()=>null):null;
 return <main id="main" className="frame information plan"><h1>Booking plan</h1>
  <PublicAccount enabled={!!process.env.BOOKEY_CUSTOMER_AUTH}>
   <Plan initial={criteria} options={options?.addons??[]}/>
  </PublicAccount>
  <a className="discovery-link" href="/search">Back to search</a></main>;
}
