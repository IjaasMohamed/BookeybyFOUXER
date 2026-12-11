"use client";
import {useState} from "react";
import {formatLkrMinor,lkrInput,parseLkrMinor} from "@/lib/pricing";
import {Field,Form,portal,type Business} from "./forms";

export type ReviewVenue={id:string;name:string;business:string;businessId:string;serviceFeeMinor:number|null};
type Receipt={operation:string;venue:string;serviceFeeMinor:number;changed:boolean};

export function VenueServiceFee({actor,businesses,venues,listError,refresh}:{actor:string;businesses:Business[];
 venues:ReviewVenue[]|null;listError:boolean;refresh:()=>Promise<ReviewVenue[]>}){
 const [business,setBusiness]=useState(""),[venueId,setVenueId]=useState("");
 const [refreshing,setRefreshing]=useState(false);
 const [feedback,setFeedback]=useState<{venue:string;text:string}|null>(null);
 const options=venues?.filter(v=>v.businessId===business)??[];
 const venue=options.find(v=>v.id===venueId);
 return <section aria-labelledby="venue-fee-heading"><h3 id="venue-fee-heading">Customer service fee</h3>
  <label>Business<select aria-label="Fee business" value={business} onChange={event=>{
   setBusiness(event.target.value);setVenueId("");setFeedback(null);
  }}><option value="">Choose a business</option>{businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  {business&&<button type="button" disabled={refreshing} onClick={async()=>{
   setRefreshing(true);try{await refresh();}catch{/* The scoped error below keeps the retry available. */}finally{setRefreshing(false);}
  }}>Refresh venue list</button>}
  {business&&listError&&<p role="status">The venue list could not be refreshed. Try again.</p>}
  {business&&(!venues?(listError?null:<p>Loading venues…</p>):options.length===0?<p>After the owner adds a venue, refresh this list to configure its fee.</p>:
   <label>Venue<select aria-label="Fee venue" value={venueId} onChange={event=>{setVenueId(event.target.value);setFeedback(null);}}>
    <option value="">Choose a venue</option>{options.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
   </select></label>)}
  {venue&&<><h4>{venue.name}</h4>
   <p>{venue.serviceFeeMinor===null?"Fee not configured. Set the customer service fee before accepting the first booking.":
    "Current customer service fee: "+formatLkrMinor(venue.serviceFeeMinor)}</p>
   <Form key={venue.id+":"+String(venue.serviceFeeMinor)} button="Save customer service fee"
    fail={text=>setFeedback({venue:venue.id,text})} submit={async values=>{
     const amount=parseLkrMinor(values.amount,{allowZero:true});
     const storage="bookey-venue-fee:"+actor+":"+venue.id;
     const fingerprint=JSON.stringify([business,venue.id,venue.serviceFeeMinor,amount]);
     const pending=sessionStorage.getItem(storage);
     let operation:string=crypto.randomUUID();
     if(pending){try{const saved=JSON.parse(pending);if(saved.fingerprint===fingerprint&&typeof saved.operation==="string")operation=saved.operation;}catch{/* An incomplete draft can be replaced. */}}
     const encoded=JSON.stringify({operation,fingerprint});sessionStorage.setItem(storage,encoded);
     try{
      const result=await portal<Receipt>("setVenueFee",{operation,business,venue:venue.id,amount:values.amount,expectedFeeMinor:venue.serviceFeeMinor});
      const updated=(await refresh()).find(v=>v.id===venue.id);
      if(sessionStorage.getItem(storage)===encoded)sessionStorage.removeItem(storage);
      const recorded=formatLkrMinor(result.serviceFeeMinor);
      setFeedback({venue:venue.id,text:updated?.serviceFeeMinor!==result.serviceFeeMinor?
       "Recorded "+recorded+". Review the current amount above.":"Saved customer service fee of "+recorded+"."});
     }catch(error){
      await refresh().catch(()=>undefined);
      throw error;
     }
    }}>
    <Field name="amount" label="Customer service fee (LKR)" inputMode="decimal" autoComplete="off"
     defaultValue={venue.serviceFeeMinor===null?"":lkrInput(venue.serviceFeeMinor)}/>
   </Form>
   <p>New bookings use the saved fee. Existing holds and confirmed bookings keep their original fee.</p>
  </>}
  {feedback?.venue===venueId&&feedback.text&&<p role="status">{feedback.text}</p>}
 </section>;
}
