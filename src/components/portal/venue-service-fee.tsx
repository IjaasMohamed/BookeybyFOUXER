"use client";
import {OfferEditor} from "@/components/transfers";
import {Feedback,Copy,Required} from "@/i18n/provider";
import {useState} from "react";
import {formatLkrMinor,lkrInput,parseLkrMinor} from "@/lib/pricing";
import {Field,Form,portal,PortalRequestError,type Business} from "./forms";

export type ReviewVenue={id:string;name:string;business:string;businessId:string;serviceFeeMinor:number|null};
type Receipt={operation:string;venue:string;serviceFeeMinor:number;changed:boolean};

export function VenueServiceFee({actor,businesses,venues,listError,refresh}:{actor:string;businesses:Business[];
 venues:ReviewVenue[]|null;listError:boolean;refresh:()=>Promise<ReviewVenue[]>}){
 const [business,setBusiness]=useState(""),[venueId,setVenueId]=useState("");
 const [refreshing,setRefreshing]=useState(false);
 const options=venues?.filter(v=>v.businessId===business)??[];
 const venue=options.find(v=>v.id===venueId);
 return <section aria-labelledby="venue-fee-heading"><h3 id="venue-fee-heading">Customer service fee</h3>
  <label><Required en={"Business"}/><select aria-label="Fee business" value={business} onChange={event=>{
   setBusiness(event.target.value);setVenueId("");
  }}><option value="">Choose a business</option>{businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  {business&&<button type="button" disabled={refreshing} onClick={async()=>{
   setRefreshing(true);try{await refresh();}catch{/* The scoped error below keeps the retry available. */}finally{setRefreshing(false);}
  }}>Refresh venue list</button>}
  {business&&listError&&<p role="status"><Required en={"The venue list could not be refreshed. Try again."}/></p>}
  {business&&(!venues?(listError?null:<p>Loading venues…</p>):options.length===0?<p><Copy en={"After the owner adds a venue, refresh this list to configure its fee."}/></p>:
   <label>Venue<select aria-label="Fee venue" value={venueId} onChange={event=>{setVenueId(event.target.value);}}>
    <option value="">Choose a venue</option>{options.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
   </select></label>)}
  {venue&&<OfferEditor key={"offer"+venue.id} actor={actor} venue={venue.id}/>}
  {venue&&<FeeEditor key={actor+":"+venue.id} actor={actor} venue={venue} refresh={refresh}/>}
 </section>;
}

type Intent={operation:string;expected:number|null;amount:number};
// Read pending saves from the original 024 client too. The expected amount belongs
// to the operation, even when the refreshed venue already shows a newer amount.
function pendingFee(key:string,venue:ReviewVenue):Intent|null{
 try{
  const stored=sessionStorage.getItem(key);
  if(!stored)return null;
  const {operation,fingerprint}=JSON.parse(stored);
  const [business,id,expected,amount]=JSON.parse(fingerprint);
  if(business===venue.businessId&&id===venue.id&&typeof operation==="string"&&
    (expected===null||Number.isSafeInteger(expected))&&Number.isSafeInteger(amount)&&amount>=0)
   return {operation,expected,amount};
 }catch{/* No usable receipt in this tab. */}
 return null;
}

function FeeEditor({actor,venue,refresh}:{actor:string;venue:ReviewVenue;refresh:()=>Promise<ReviewVenue[]>}){
 const key="bookey-venue-fee:"+actor+":"+venue.id;
 const [pending,setPending]=useState(()=>pendingFee(key,venue));
 const [feedback,setFeedback]=useState("");
 const value=pending?.amount??venue.serviceFeeMinor;
 return <><h4>{venue.name}</h4>
  <p>{venue.serviceFeeMinor===null?"Fee not configured. Set the customer service fee before accepting the first booking.":
   "Current customer service fee: "+formatLkrMinor(venue.serviceFeeMinor)}</p>
  {pending&&<p><Copy en={"Pending fee review for"}/> {formatLkrMinor(pending.amount)}<Copy en={". Save the same amount to retry it. Enter a different amount for a new edit."}/></p>}
  <Form key={String(venue.serviceFeeMinor)+":"+pending?.operation} button="Save customer service fee"
   fail={setFeedback} submit={async values=>{
    const amount=parseLkrMinor(values.amount,{allowZero:true});
    if(!pending&&amount===venue.serviceFeeMinor){
     const current=(await refresh()).find(v=>v.id===venue.id);
     setFeedback(current?.serviceFeeMinor===amount?"This fee is already current.":"The current service fee changed. Review the new amount.");
     return;
    }
    const intent=pending?.amount===amount?pending:{operation:crypto.randomUUID(),expected:venue.serviceFeeMinor,amount};
    const {operation,expected}=intent;
    const business=venue.businessId;
    const fingerprint=JSON.stringify([business,venue.id,expected,amount]);
    const encoded=JSON.stringify({operation,fingerprint});
    try{sessionStorage.setItem(key,encoded);}
    catch{throw new Error("Enable session storage before saving a customer service fee.");}
    function clear(){
     if(sessionStorage.getItem(key)===encoded)sessionStorage.removeItem(key);
     setPending(null);
    }
    let result:Receipt;
    try{
     result=await portal<Receipt>("setVenueFee",{operation,business,venue:venue.id,amount:values.amount,expectedFeeMinor:expected});
    }catch(error){
     const rejected=error instanceof PortalRequestError&&error.status===409;
     await refresh().catch(()=>undefined);
     if(rejected)clear();
     else setPending(intent);
     if(error instanceof PortalRequestError)throw error;
     throw new Error("Save not confirmed. Retry the pending amount to check the result.");
    }
    const recorded=formatLkrMinor(result.serviceFeeMinor);
    const updated=(await refresh().catch(()=>[])).find(v=>v.id===venue.id);
    if(!updated){
     setPending(intent);
     setFeedback("Recorded "+recorded+". Refresh the venue list to check the current fee.");
     return;
    }
    clear();
    setFeedback(updated.serviceFeeMinor!==result.serviceFeeMinor?
     "Recorded "+recorded+". Review the current amount above.":"Saved customer service fee of "+recorded+".");
   }}>
   <Field name="amount" label="Customer service fee (LKR)" inputMode="decimal" autoComplete="off"
    defaultValue={value===null?"":lkrInput(value)}/>
  </Form>
  <p><Copy en={"New bookings use the saved fee. Existing holds and confirmed bookings keep their original fee."}/></p>
  {feedback&&<p role="status"><Feedback text={feedback}/></p>}
 </>;
}
