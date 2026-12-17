import {Copy,Required} from "@/i18n/provider";
import {GuestHold} from "./guest-hold";
import {provider} from "@/lib/guest/verification";
import {z} from "zod";
export default async function Page({searchParams}:{searchParams:Promise<{resource?:string;rebook?:string}>}) {
  const resource=z.uuid().safeParse((await searchParams).resource);
  let available=true;
  try { provider(); } catch { available=false; }
  return <main id="main" tabIndex={-1} className="frame information"><h1><Required en={"Reserve a unit"}/></h1>
    {!resource.success?<p><Copy en={"Select a unit from the search results."}/></p>:available?<GuestHold accountEnabled={!!process.env.BOOKEY_CUSTOMER_AUTH} resource={resource.data} rebook={(await searchParams).rebook==="1"}/>:<p><Required en={"Guest verification is currently unavailable."}/></p>}</main>;
}
