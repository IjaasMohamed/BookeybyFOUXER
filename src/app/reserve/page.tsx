import {Copy,Required} from "@/i18n/provider";
import {bookingQuery} from "@/lib/booking/gateway";
import {GuestHold,type InitialAvailability} from "./guest-hold";
import {provider} from "@/lib/guest/verification";
import {query,type Params} from "@/lib/find";
import {z} from "zod";
export default async function Page({searchParams}:{searchParams:Promise<Params>}) {
  const resource=z.uuid().safeParse((await searchParams).resource);
  const state=await searchParams,parsed=query.safeParse(state);
  const count=z.string().regex(/^(?:[1-9]|[1-3][0-9]|4[0-8])$/).optional().safeParse(state.slots);
  if(!parsed.success||!count.success||+parsed.data.units!==1||(parsed.data.day&&(!count.data||!parsed.data.minutes)))
    return <main id="main"><a href="/search"><Copy en="Check search options"/></a></main>;
  const selection={...parsed.data,slots:Number(count.data)||null,players:state.players?parsed.data.players:""};
  let available=true;
  try { provider(); } catch { available=false; }
  const snapshot=available&&resource.success&&selection.day&&selection.slots
    ?await bookingQuery<InitialAvailability>("configuredAvailability",[resource.data,selection.day,selection.slots,Number(selection.players)||null,"[]"]).catch(()=>null):null;
  return <main id="main" tabIndex={-1} className="frame information"><h1><Required en={"Reserve a unit"}/></h1>
    {!resource.success?<p><Copy en={"Select a unit from the search results."}/></p>:available?<GuestHold snapshot={snapshot} selection={selection} accountEnabled={!!process.env.BOOKEY_CUSTOMER_AUTH} resource={resource.data} rebook={(await searchParams).rebook==="1"}/>:<p><Required en={"Guest verification is currently unavailable."}/></p>}</main>;
}
