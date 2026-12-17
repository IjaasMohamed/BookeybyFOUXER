import {account} from "@/lib/customer/client";
import {formatLkrMinor} from "@/lib/pricing";
export type Payment={currency:"LKR";totalMinor:number;collectedMinor:number;refundedMinor:number;balanceMinor:number;refundDueMinor:number;status:string};
export type AddonLine={id:string;name:string;quantity:number;basis:"booking"|"player";players:number;unitMinor:number;totalMinor:string};
export type BookingQuote={revision:string;start:string;end:string;durationMinutes:number;baseMinor:string;addonsMinor:string;venueMinor:string;feeMinor:string;totalMinor:string;refundDueMinor?:string;addons:AddonLine[]};
export type Booking={termsVersion?:number;termsText?:string;original?:{base:number;addons:number;serviceFee:number;total:number}|null;entries?:{kind:string;amount:number;at:string}[];endReason?:string|null;id:string;resource:string;venueName:string;resourceName:string;state:string;desk:string|null;demo:boolean;start:string;end:string;expiresAt:string;serverTime:string;noticeMinutes:number;slotCount:number|null;slotMinutes:number|null;durationMinutes:number;players:number|null;addons:AddonLine[];baseMinor:number;addonsMinor:number;venueMinor:number;feeMinor:number;currency:"LKR";qrPayload:string|null;payment:Payment;
 quote?:{base:number;addons?:number;tax:number;serviceFee:number;total:number;dueNow:number;dueAtVenue:number}};
export type Credential={id:string;token:string};
export type Access=Credential|{id:string;scope:string};
export const money=formatLkrMinor;
export function remember(credential:Credential){sessionStorage.setItem("bookey-ticket-"+credential.id,JSON.stringify(credential));}
export async function bookingAction<T=Booking>(credential:Access,action:string,key:string,fields:object={}):Promise<T>{
 if("scope" in credential)return account<T>(action,credential.scope,{id:credential.id,...fields,...(["move","cancel"].includes(action)?{operation:key}:{})});
 const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key,Authorization:"Bearer "+credential.token},body:JSON.stringify({action,id:credential.id,...fields})});
 const data=await response.json();
 if(!response.ok&&response.status!==410)throw Error(data.error);
 return data.booking;
}
export function privateManageLink(c:Credential){return "/manage#"+new URLSearchParams({id:c.id,key:c.token});}
