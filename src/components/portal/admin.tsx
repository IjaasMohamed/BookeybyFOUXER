"use client";
import {Copy,useWords,Required} from "@/i18n/provider";
import {Policies,PrivacyQueue} from "./policy";
import {Analytics} from "./analytics";
import {QuestionDesk} from "@/components/community/questions";
import {CommunitySection} from "@/components/community/panel";
import { useEffect, useState } from "react";
import { BrandLogo,FouxerLogo } from "@/components/brand";
import { CompanyLinks } from "@/components/public-shell";
import { company } from "@/config/company";
import { Field,Form,portal,type Business } from "./forms";
import {DeliveryHealth} from "../messages";
import {PlatformAccess,type Officer} from "./platform-access";
import { Oversight } from "./oversight";
import {SubscriptionAdmin} from "./subscription-admin";
type Card={email:string;password:string};
export function Admin({actor,fail,enter}:{enter:()=>void;actor:string;fail:(s:string)=>void}) {
 const tr=useWords();
  const [people,setPeople]=useState<Officer[]>([]);
  const refreshPeople=async()=>setPeople(await portal<Officer[]>("platformRoster"));
  const [rows,setRows]=useState<Business[]>([]);
  const [card,setCard]=useState<Card|null>(null);
  const refresh=async()=>setRows(await portal<Business[]>("businesses"));
  useEffect(()=>{
    let current=true;
    const failed=(e:Error)=>{if(current)fail(e.message);};
    portal<Officer[]>("platformRoster").then(data=>{if(current)setPeople(data);}).catch(failed);
    portal<Business[]>("businesses").then(data=>{if(current)setRows(data);}).catch(failed);
    return ()=>{current=false;};
  },[fail]);
  if(card){
    const login=location.origin+"/business/login";
    const share=new URL("/",company.whatsapp);
    share.searchParams.set("text",company.brandName+" business login: "+login+" · "+card.email);
    return <section className="handover"><BrandLogo/><FouxerLogo/><h2><Required en={"Credential handover"}/></h2>
      <p><Copy en={"Shown once. Deliver privately to the business owner."}/></p><dl><dt>Login</dt><dd>{login}</dd><dt><Required en={"Email"}/></dt><dd>{card.email}</dd><dt><Required en={"Temporary password"}/></dt><dd data-sensitive>{card.password}</dd></dl>
      <button onClick={()=>navigator.clipboard.writeText([login,card.email,card.password].join("\n")).catch(()=>fail("Clipboard unavailable"))}>Copy credentials</button>
      <button onClick={()=>window.print()}>Print card</button> <a target="_blank" rel="noreferrer" href={share.href}>Share login instructions</a>
      <CompanyLinks/><button onClick={()=>setCard(null)}>Close card</button></section>;
  }
  return <><section><h2><Required en={"Businesses"}/></h2>{rows.length===0 && <p>No registered businesses.</p>}
    {rows.map(b=><article key={b.id}><strong>{b.demo?"DEMO · ":""}{b.name}</strong><p>{b.status.replace("_"," ")} · {b.phase??"No issued account"}</p>
      {b.phase && <button onClick={async()=>{try{fail("");setCard(await portal<Card>("issue",{business:b.id,operation:b.pending??crypto.randomUUID()}));await refresh();}catch(e){fail((e as Error).message);}}}>{tr(b.pending?"Retry issuance":"Reissue credentials")}</button>}
    </article>)}</section>
    <Analytics businesses={rows}/>
    <QuestionDesk/>
    <CommunitySection mode="moderation"/>
    <CommunitySection mode="settings"/>
    <SubscriptionAdmin actor={actor} businesses={rows}/>
    <DeliveryHealth/>
    <Policies/><PrivacyQueue people={people}/>
    <PlatformAccess people={people} rows={rows} refresh={async()=>{await refreshPeople();await refresh();}} enter={enter}/>
    <Oversight people={people} actor={actor} rows={rows} refresh={refresh} fail={fail}/>
    <section><h2><Required en={"Register a business"}/></h2><Form fail={fail} button="Issue credentials" submit={async f=>{
      try{setCard(await portal<Card>("register",{business:crypto.randomUUID(),operation:crypto.randomUUID(),fields:{...f,demo:f.demo==="on"}}));}
      finally{await refresh();}
    }}>
    <Field name="name" label="Business name"/><Field name="kind" label="Business type"/><Field name="district" label="District"/>
    <Field name="city" label="City"/><Field name="contact" label="Contact person"/><Field name="phone" label="Phone (+94)" type="tel"/>
    <Field name="email" label="Owner email" type="email"/><Field name="commission" label="Commission (%)" type="number" min="0" max="100" step=".01"/>
    <Field name="billing" label="Billing terms"/><label><input type="checkbox" name="demo"/> Synthetic DEMO business</label>
    </Form></section></>;
}
