import type {Payment,AddonLine} from "@/lib/booking/client";
export type Interval={start:string;end:string};
export type CalendarRow=Interval&{id:string;resource:string;name:string;busyEnd:string;state:string;desk:string|null;
 note:string|null;reason:string|null;display:string;createdAt:string|null;completedAt:string|null;
 payment:Payment;canRecordPayment:boolean;canRecordCollection:boolean;canRecordRefund:boolean;demo:boolean};
export type Metrics={day?:string;bookingCount:number;holdCount?:number;historyCount?:number;openMinutes:number;bookedMinutes:number;
 closedMinutes:number;blockedMinutes:number;closedOpenMinutes?:number;closedResourceCount?:number;recordedClosedMinutes?:number;outsideOpenMinutes:number;occupancy:number|null;bookedMinor:string;collectedMinor:string;refundedMinor:string;netMinor:string};
export type Schedule={rows:CalendarRow[];resources:{id:string;name:string;available:Interval[];closed:Interval[]}[];
 metrics:Metrics;cursor:string;count:number;serverTime:string};
export type Month={month:string;days:Metrics[];totals:Metrics};
export type Detail=CalendarRow&{planItem:boolean;createdBy?:string|null;players?:number|null;teams?:number|null;requests?:string|null;customer:{kind:string;name:string|null;contact:string|null;league:string|null}|null;channel:string;addons:AddonLine[]|null;durationMinutes:number;slotMinutes:number|null;baseMinor:string;venueMinor:string;feeMinor:string;
 completedBy:string|null;delivery:{message:string;receipt:string};actions:Record<string,boolean>;
 payments:{id:string;kind:string;amountMinor:string;method:string;reference:string;recordedAt:string}[]|null;
 history:{event:string;at:string;actor:string|null;changes:{inventory:string;attendance:string|null;start:string;end:string;resource:string}}[]};
export const dayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Colombo",year:"numeric",month:"2-digit",day:"2-digit"});
export const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",hour:"2-digit",minute:"2-digit"});
export const timestamp=(value:string)=>new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Colombo",dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
export function cash(value:string){const minor=BigInt(value),n=minor<0n?-minor:minor;return (minor<0n?"−":"")+"LKR "+(n/100n).toLocaleString("en-LK")+"."+(n%100n).toString().padStart(2,"0");}
export function civilDay(day:string,offset:number){const d=new Date(day+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);}
export function civilMonth(day:string,offset:number){const d=new Date(day.slice(0,7)+"-01T00:00:00Z");d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,10);}
export function intervalLabel(span:Interval,day:string){
 const midnight=Date.parse(day+"T00:00:00+05:30"),next=midnight+86400000;
 return (Date.parse(span.start)<midnight?"00:00":clock.format(new Date(span.start)))+"–"+
  (Date.parse(span.end)>=next?"24:00":clock.format(new Date(span.end)));
}

export function closureLabel(metrics:Metrics){
 if(metrics.openMinutes===0)return "Closed · no open hours";
 if((metrics.closedOpenMinutes??0)>=metrics.openMinutes)return "Closed · all open hours";
 if((metrics.recordedClosedMinutes??0)>0)return "Partial closure recorded";
 if(metrics.blockedMinutes>0)return "Blocks recorded";
 return "Open hours configured";
}
