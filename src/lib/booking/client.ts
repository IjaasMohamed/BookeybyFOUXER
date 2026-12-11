export type Payment={currency:"LKR";totalMinor:number;collectedMinor:number;refundedMinor:number;balanceMinor:number;refundDueMinor:number;status:string};
export type Booking={endReason?:string|null;id:string;resource:string;venueName:string;resourceName:string;state:string;desk:string|null;demo:boolean;start:string;end:string;expiresAt:string;serverTime:string;noticeMinutes:number;slotCount:number;venueMinor:number;feeMinor:number;currency:"LKR";qrPayload:string|null;payment:Payment;
 quote?:{base:number;tax:number;serviceFee:number;total:number;dueNow:number;dueAtVenue:number}};
export type Credential={id:string;token:string};
export const money=(n:number)=>new Intl.NumberFormat("en-LK",{style:"currency",currency:"LKR"}).format(n/100);
export function remember(credential:Credential){sessionStorage.setItem("bookey-ticket-"+credential.id,JSON.stringify(credential));}
export async function bookingAction(credential:Credential,action:string,key:string,fields:object={}):Promise<Booking>{
 const response=await fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":key,Authorization:"Bearer "+credential.token},body:JSON.stringify({action,id:credential.id,...fields})});
 const data=await response.json();
 if(!response.ok&&response.status!==410)throw Error(data.error);
 return data.booking;
}
export function privateManageLink(c:Credential){return "/manage#"+new URLSearchParams({id:c.id,key:c.token});}
