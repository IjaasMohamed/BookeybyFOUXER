import "server-only";
import {createHash} from "node:crypto";
import {z} from "zod";
import {occupancy,type VenueRange} from "./report";

export type SportFacts={sport:string;reviews:number;people:number;rating:number};
type Outcome="observe"|"check";
type Options={enabled:boolean;budget:number;timeout:number;infer:(data:string,signal:AbortSignal)=>Promise<string>};
const off:Options={enabled:false,budget:0,timeout:100,infer:async()=>""};
const verdict=z.strictObject({action:z.enum(["observe","check"])});
const cache=new Map<string,{until:number;choice:Outcome}>();

// Inference may choose between two fixed suggestions. It never writes prose or receives records.
export async function suggestion(scope:string,language:string,figures:number[],options:Options=off):Promise<Outcome>{
 if(!options.enabled||!Number.isInteger(options.budget)||options.budget<1||options.budget>100)return "observe";
 const data=JSON.stringify(figures);
 if(data.length>512||!figures.every(Number.isFinite))return "observe";
 const key=createHash("sha256").update(JSON.stringify([1,scope,language,data])).digest("hex");
 const hit=cache.get(key);
 if(hit&&hit.until>Date.now())return hit.choice;
 const abort=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  options.budget--;
  const raw=await Promise.race([options.infer(data,abort.signal),new Promise<never>((_,reject)=>{
   timer=setTimeout(()=>{abort.abort();reject(Error("timeout"));},Math.min(500,options.timeout));
  })]);
  if(typeof raw!=="string"||raw.length>80)return "observe";
  const choice=verdict.parse(JSON.parse(raw)).action;
  if(cache.size>=128)cache.delete(cache.keys().next().value!);
  cache.set(key,{until:Date.now()+60000,choice});
  return choice;
 }catch{return "observe";}finally{clearTimeout(timer);}
}

export async function ownerInsight(x:Pick<VenueRange,"bookings"|"hours">,period:string,scope:string,options=off){
 const byHour=Array.from({length:24},(_,hour)=>({hour,used:0,open:0}));
 for(const [,hour,used,open] of x.hours)if(open){byHour[hour].used+=used;byHour[hour].open+=open;}
 const ranked=byHour.filter(h=>h.open).sort((a,b)=>a.used/a.open-b.used/b.open);
 const low=ranked[0],high=ranked.at(-1);
 const basis=period+" · "+x.bookings+" bookings.";
 if(!low||!high||x.bookings<3||low.used*high.open===high.used*low.open)
  return {insight:basis+" Insufficient evidence to distinguish quiet hours."};
 const describe=(h:typeof low)=>String(h.hour).padStart(2,"0")+":00 ("+occupancy(h.used,h.open)+")";
 const choice=await suggestion(scope,"en",[x.bookings,low.hour,low.used,low.open,high.hour,high.used,high.open],options);
 return {insight:basis+" Among hours with opening capacity, "+describe(low)+" had lower occupancy than "+describe(high)+".",
  proposal:choice==="check"?"Check the quieter hour against your staffing schedule.":"Compare the quieter hour with another period before changing availability."};
}

export function publicInsight(data:SportFacts|null){
 if(!data||data.people<3)return "Insufficient evidence. At least three verified reviewers are needed for this sport.";
 return data.sport+" at this venue averaged "+data.rating.toFixed(1)+" / 5 across "+data.reviews+
  " approved reviews from "+data.people+" verified players. Based on all currently eligible visits.";
}
