import {bookingQuery} from "@/lib/booking/gateway";
import {query,params,planUrl,reserve,type Params,type Listing} from "@/lib/find";
import {SearchForm} from "./search-form";
import {MapView,Rates} from "./discover";
import {Questions,type Pair} from "./community/questions";
import {formatLkrMinor as money} from "@/lib/pricing";
import {Copy,Required} from "@/i18n/provider";

export async function Games({resource,venue,state}:{resource:string;venue:string;state:Params}){
 const result=query.safeParse(state);
 if(!result.success)return <p role="alert"><a href="/search"><Copy en="Check search options"/></a></p>;
 const c=result.data;
 const [all,pairs]=await Promise.all([
  bookingQuery<Listing[]>("discovery",[{...c,sport:"",destination:""}]).catch(()=>null),
  bookingQuery<Pair[]>("questions",[venue]).catch(()=>null)
 ]);
 const row=all?.find(x=>x.resource_id===resource);
 if(!all||!row)return <p role="status"><Copy en="Availability could not refresh. Check again before booking."/></p>;
 const units=all.filter(x=>x.profile.id===venue);
 const similar=new Map(all.filter(x=>x.profile.id!==venue&&x.city===row.city&&x.sport_id&&x.sport_id===row.sport_id).map(x=>[x.profile.id,x]));
 return <>
 <section id="games"><h2><Copy en="Games and prices"/></h2>
 <a href={"/search?"+params(c)}><Copy en="Back to search results"/></a>
 <SearchForm destination={c.destination} sport={c.sport} criteria={c} venue={resource}/>
 {+c.units>2&&<p role="status"><Copy en="Comparison only. Group booking is unavailable."/></p>}
 <table className="games"><thead><tr><th><Copy en="Unit and capacity"/></th><th><Copy en="Available times in Colombo"/></th></tr></thead>
 <tbody>{units.map(u=>{
  const selected=u.times.find(t=>t.at===c.at);
  const later=u.times.filter(t=>t.at>c.at);
  return <tr key={u.resource_id} data-unit={u.resource_id}><th scope="row">{u.unit} · {u.sport_label}
    <p>{u.capacity} <Copy en="players"/> · {u.min*u.step}–{u.max*u.step} min</p>
    <Rates u={u}/><p><Copy en="Change deadline in minutes before play"/> · {u.hours}</p></th>
   <td>{!c.day?<Copy en="Choose a date to see times."/>:<>
    <p>{c.day} · {u.minutes} min · {c.players} <Copy en="players"/></p>
    {u.closed&&<p><Copy en="Owner closure on this day"/></p>}
    {c.at&&!selected&&<p>{c.at} · <Copy en="Unavailable"/> <a href={planUrl(u,c,c.at)}>Join waitlist</a></p>}
    {!(selected||later.length)&&<p><Copy en="No matching start. Check party, duration or another date."/></p>}
    {(selected?[selected,...later]:later).map((t,i)=><details key={t.at} open={!i}>
     <summary>{t.at} · {money(t.price)}</summary>
     <Copy en="Base price"/> {money(t.base)} + <Copy en="Service fee"/> {money(t.fee)}
     {+c.units===2&&units.filter(other=>other.resource_id!==u.resource_id&&other.sport_id===u.sport_id&&other.minutes===u.minutes&&other.times.some(x=>x.at===t.at)).map(other=>
      <a key={other.resource_id} href={planUrl(u,c,t.at,other)}>Book together · {u.unit} + {other.unit} · {t.at}</a>)}
     {+c.units===1&&<a href={planUrl(u,c,t.at)}>Weekly, split or voucher</a>}
     {+c.units===1&&<a href={reserve(u,c,t)}><Copy en="Reserve"/> {u.unit} · {t.at}</a>}
    </details>)}</>}</td></tr>;
 })}</tbody></table>
 {!c.day&&+c.units===1&&<a className="button button-primary" href={reserve(row,c)}><Required en="Choose a slot"/></a>}
 </section>
 <MapView rows={units} c={c}/>
 <Questions venue={venue} pairs={pairs} accounts={!!process.env.BOOKEY_CUSTOMER_AUTH}/>
 {similar.size>0&&<section><h2><Copy en="Same sport nearby in this city"/></h2>
 {[...similar.values()].slice(0,4).map(u=><p key={u.resource_id}><a href={"/venue/"+u.resource_id+"?"+params(c)}>{u.venue}</a></p>)}</section>}
 </>;
}
