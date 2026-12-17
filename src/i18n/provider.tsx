"use client";
import {createContext,useContext,useState,useCallback,type ReactNode} from "react";
import {language,phrase,matches,countdown,displayError,type Locale,type Message,type Draft} from "./messages";

const Context=createContext<{locale:Locale;choose:(value:string,guest?:boolean)=>void}>({locale:"en",choose:()=>{}});
export function LanguageProvider({initial,children}:{initial:Locale;children:ReactNode}){
 const [locale,setLocale]=useState(initial);
 const choose=useCallback((value:string,guest=true)=>{
  const next=language(value);
  if(guest)document.cookie="bookey-language="+next+"; Path=/; SameSite=Lax; Max-Age=31536000"+(location.protocol==="https:"?"; Secure":"");
  setLocale(next);
  document.documentElement.lang=next;
 },[]);
 return <Context.Provider value={{locale,choose}}>{children}</Context.Provider>;
}

export const guestLanguage=()=>language(document.cookie.match(/(?:^|; )bookey-language=(en|si|ta)(?:;|$)/)?.[1]);
export const useLanguage=()=>useContext(Context);
export function useWords(){
 const {locale}=useLanguage();
 return (source:string)=>phrase(locale,source);
}
export function LanguageMenu(){
 const {locale,choose}=useLanguage();
 return <select className="language-menu" aria-label={phrase(locale,"Language")} value={locale} onChange={e=>choose(e.target.value)}>
  <option lang="en" value="en">English</option><option lang="si" value="si">සිංහල</option><option lang="ta" value="ta">தமிழ்</option>
 </select>;
}
export function Required({en}:{en:Draft & Message}){
 return phrase(useLanguage().locale,en);
}
export function Copy({en}:{en:Message}){
 const {locale}=useLanguage();
 const name=phrase(locale,en);
 return locale!=="en"&&name===en?<span lang="en">{en}</span>:name;
}
export function Feedback({text}:{text:string}){
 const {locale}=useLanguage();
 const en=displayError(text);
 const name=phrase(locale,en);
 return locale!=="en"&&name===en?<span lang="en">{en}</span>:name;
}
const paymentLabels={
 unpaid:"unpaid", paid:"paid", partially_paid:"partially paid",
 refunded:"refunded", refund_pending:"refund pending"
} as const satisfies Record<string,Draft>;
export function PaymentStatus({status}:{status:string}){
 const en=Object.hasOwn(paymentLabels,status)?paymentLabels[status as keyof typeof paymentLabels]:"Status unavailable";
 return <Required en={en}/>;
}
export function Matches({count}:{count:number}){
 return matches(useLanguage().locale,count);
}
export function Clock({seconds}:{seconds:number}){
 return countdown(useLanguage().locale,seconds);
}
