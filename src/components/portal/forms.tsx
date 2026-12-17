"use client";
import type { FormEvent, ReactNode } from "react";
export type Values = Record<string,string>;
export class PortalRequestError extends Error {
  constructor(message:string,readonly status:number,readonly removed=false){super(message);}
}
export async function portal<T>(action:string, values:object={}):Promise<T> {
  const response=await fetch("/api/portal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...values,action}),cache:"no-store"});
  const result=await response.json();
  if (result?.accessChanged) throw new PortalRequestError("Workspace access changed",403);
  if (!response.ok) throw new PortalRequestError(result.error,response.status,result.removed===true);
  return result;
}
export function Field({name,label,type="text",...props}:{name:string;label:string;type?:string;required?:boolean;min?:string;max?:string;step?:string;defaultValue?:string;autoComplete?:string;inputMode?:"decimal"|"numeric"|"text"|"email"|"tel"|"url"|"search"|"none"}) {
  return <label>{label}<input name={name} type={type} required {...props}/></label>;
}
export function Form({children,submit,button,fail}:{children:ReactNode;submit:(values:Values)=>Promise<void>;button:string;fail:(msg:string)=>void}) {
  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const fieldset=form.querySelector("fieldset")!;
    if(fieldset.disabled) return;
    const data=Object.fromEntries(new FormData(form)) as Values;
    fieldset.disabled=true;
    fail("");
    try {await submit(data);} catch(e){fail(e instanceof Error?e.message:"Request unsuccessful");}
    finally {fieldset.disabled=false;}
  }
  return <form onSubmit={send}><fieldset>{children}<button type="submit">{button}</button></fieldset></form>;
}
export type Business={id:string;name:string;status:string;phase:string|null;pending:string|null;demo:boolean};

export function Choice({name,label,options,value}:{name:string;label:string;options:string[];value?:string}){
  return <label>{label}<select name={name} aria-label={label} defaultValue={value}>{options.map(o=><option key={o} value={o}>{o==="walk_in"?"Walk-in":o.replaceAll("_"," ")}</option>)}</select></label>;
}
