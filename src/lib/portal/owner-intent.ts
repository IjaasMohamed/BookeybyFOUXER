export type OwnerIntent={key:string;fingerprint:string;retryable:boolean};
type StoragePort=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type Outcome={ok:boolean;status:number;error?:unknown};
// Used by the hook after an asynchronous response: storage may now belong to a newer operation.
export function settleOwnerWrite(storage:StoragePort,name:string,current:OwnerIntent,response:Outcome){
 const raw=storage.getItem(name);let latest:OwnerIntent|null=null;
 try{latest=raw?JSON.parse(raw) as OwnerIntent:null;}catch{return "superseded" as const;}
 if(!latest||latest.key!==current.key)return "superseded" as const;
 if(response.ok){storage.removeItem(name);return "completed" as const;}
 if(latest.fingerprint!==current.fingerprint)return "superseded" as const;
 if(response.status>=400&&response.status<500&&!String(response.error).includes("operation key")&&!String(response.error).includes("request was stopped"))
  storage.setItem(name,JSON.stringify({...latest,retryable:true}));
 return "retained" as const;
}
