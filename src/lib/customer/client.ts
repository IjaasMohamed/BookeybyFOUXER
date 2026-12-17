export type Profile={policy:number;revision:number;analytics:boolean;renew:boolean;scope:string;name:string;phone:string|null;phoneVerified:false;language:"en"|"si"|"ta";
 updates:boolean;started:string;expires:string;mock:boolean};
export type AccountState=Partial<Profile>&{signedOut?:boolean;providerPending?:boolean};
export class AccountError extends Error {
 constructor(message:string,readonly status:number){super(message);}
 get denied(){return this.status===401||this.status===403;}
}
export async function account<T>(action:string,scope?:string,data:object={},proof?:string):Promise<T>{
 const response=await fetch("/api/customer",{method:"POST",cache:"no-store",headers:{
  "Content-Type":"application/json",...(scope?{"X-Account-Scope":scope}:{}),...(proof?{Authorization:"Bearer "+proof}:{})
 },body:JSON.stringify({...data,action})});
 if(!response.ok){
  if(scope&&[401,403].includes(response.status))window.dispatchEvent(new Event("account-check"));
  throw new AccountError((await response.json()).error,response.status);
 }
 return response.json();
}
export const localDate=(value:string)=>new Intl.DateTimeFormat("en-GB",{
 timeZone:"Asia/Colombo",dateStyle:"medium",timeStyle:"short"
}).format(new Date(value));
export const pendingKey="bookey-guest-claim";
export function openClaim(id:string){
 const previous=JSON.parse(sessionStorage.getItem(pendingKey)??"null");
 if(previous?.id!==id)sessionStorage.setItem(pendingKey,JSON.stringify({id,operation:crypto.randomUUID()}));
}
