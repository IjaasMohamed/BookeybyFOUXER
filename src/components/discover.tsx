"use client";
import Image from "next/image";
import {useSearchParams} from "next/navigation";
import {SearchForm} from "./search-form";
import {useRef,useState,type MouseEvent} from "react";
import {compare,planUrl,located,params,query,reserve,type Listing,type Criteria,type Position} from "@/lib/find";
import lanka from "@/data/lanka.json";
import {useWords} from "@/i18n/provider";
import {formatLkrMinor as money} from "@/lib/pricing";
import {SportScene} from "./sport-scene";
import {Favourite} from "./customer-actions";
import {Recent} from "./find-controls";
import {DiscoveryClosures} from "./public-closures";

const x=(lon:number)=>(lon-79.4)*100,y=(lat:number)=>(10.1-lat)*100;
const outline=lanka.flatMap(polygon=>polygon.map(ring=>"M"+ring.map(([lon,lat])=>x(lon)+","+y(lat)).join("L")+"Z")).join("");
export function MapView({rows,c}:{rows:Listing[];c:Criteria}){
 const tr=useWords(),[zoom,set]=useState(1);
 return <section className="country"><h2>{tr("Sri Lanka overview")}</h2>
 <button disabled={zoom===1} onClick={()=>set(zoom-1)}>{tr("Zoom out")}</button> {zoom}× <button disabled={zoom===8} onClick={()=>set(zoom+1)}>{tr("Zoom in")}</button>
 <div className="pan" role="region" aria-label={tr("Map")} tabIndex={0}>
 <div style={{width:zoom*270,height:zoom*435,position:"relative"}}>
 <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 270 435"><path d={outline} fill="currentColor" opacity=".2"/></svg>
 {rows.map((r,i)=>located(r.profile)&&r.profile.longitude>=79.4&&r.profile.longitude<=82.1&&r.profile.latitude>=5.75&&r.profile.latitude<=10.1?
 <a key={r.resource_id} style={{left:x(r.profile.longitude)*zoom,top:y(r.profile.latitude)*zoom}} className="pin" title={r.venue+" · "+r.unit}
 aria-label={(i+1)+" · "+r.venue+" · "+r.unit} href={"/venue/"+r.resource_id+"?"+params(c)+"#games"}>{i+1}</a>:null)}
 </div></div><small>Natural Earth 5.1.2 · {tr("Overlapping or missing pins? Use the full list.")}</small></section>;
}
function Photos({images}:{images:Listing["profile"]["gallery"]}){
 const tr=useWords(),[i,set]=useState(0),touch=useRef(0);
 const move=(n:number)=>set((i+n+images.length)%images.length);
 if(!images.length)return <p>{tr("No venue photos supplied.")}</p>;
 return <div onTouchStart={e=>touch.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-touch.current;if(Math.abs(dx)>50)move(dx<0?1:-1);}}>
 <Image unoptimized src={"/api/gallery/"+images[i].id} width={480} height={300} loading="lazy" alt={images[i].alt}/>
 {images.length>1&&<><button onClick={()=>move(-1)}>{tr("Previous photo")}</button> <span aria-live="polite">{i+1}/{images.length}</span> <button onClick={()=>move(1)}>{tr("Next photo")}</button></>}</div>;
}
export function Rates({u}:{u:Listing}){
 const tr=useWords();
 return <>{u.rates.map((r,i)=><p key={i}>{money(r.price)} / {tr(r.basis==="player_hour"?"player hour":"hour")} · {r.category}</p>)}
 {!u.rates.length&&<p>{tr("No current rate published")}</p>}</>;
}
function switchView(e:MouseEvent<HTMLAnchorElement>){
 if(e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
 e.preventDefault();
 window.history.pushState(null,"",e.currentTarget.href);
}
export function Results({rows,c:initial}:{rows:Listing[];c:Criteria}){
 // The router tracks public view/page history. The browser fix stays in this instance.
 const current=useSearchParams();
 const c=current?query.parse({...initial,view:current.get("view")??"list",page:current.get("page")??"1"}):initial;
 const tr=useWords(),[pos,locate]=useState<Position>(),[notice,msg]=useState("");
 const {items,closed,page,pages,total}=compare(rows,pos&&c.sort==="top"?{...c,sort:"distance"}:c,pos);
 const popular=new Map<string,number>(),seen=new Set<string>();
 for(const r of rows)if(r.visits&&!seen.has(r.profile.id)){seen.add(r.profile.id);popular.set(r.city,(popular.get(r.city)??0)+r.visits);}
 function near(){
  const fail=()=>{locate(undefined);msg("Location unavailable. Enter a city or area instead.");};
  msg("Finding your location…");
  if(!navigator.geolocation)return fail();
  navigator.geolocation.getCurrentPosition(({coords:p})=>{
   if(!located(p)||!(p.accuracy>0&&p.accuracy<=5000))return fail();
   locate({latitude:p.latitude,longitude:p.longitude});msg("Straight-line distances in km");
  },fail,{timeout:8000,maximumAge:0});
 }
 return <>
 <SearchForm key={c.view} destination={c.destination} sport={c.sport} criteria={c}/>
 <Recent c={c}/><div className="find-links"><button onClick={near}>{tr("Near me")}</button>
 {(["list","grid","map"] as const).map(view=><a onClick={switchView} key={view} href={"/search?"+params(c,{view})} aria-current={view===c.view?"page":undefined}>{tr(view)}</a>)}</div>
 <p role="status">{tr(notice||((c.km||c.sort==="distance")&&!pos?"Choose Near me to compare distance.":""))}</p>
 <details><summary>{tr("Popular destinations and deals")}</summary>
 {[...popular].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([city,n])=><p key={city}>{city} · {n} {tr("verified visits in 30 days")}</p>)}
 {!popular.size&&<p>{tr("No verified visits in the last 30 days.")}</p>}<p>{tr("No published deals.")}</p></details>
 {+c.units>2&&<p role="status">{tr("Comparison only. Group booking is unavailable.")}</p>}
 {c.km&&!pos?<p><a className="discovery-link" href={"/search?"+params(c,{km:"",sort:"top",page:"1"})}>{tr("Remove distance filter and show all matching venues")}</a></p>:<>
 {c.view==="map"&&<MapView rows={items.map(x=>x.u)} c={c}/>}
 {!c.day&&<DiscoveryClosures resources={items.map(x=>x.u.resource_id)}/>}
 {closed.map(({u})=><p key={u.resource_id}>{u.venue} · {u.unit} · {tr(c.at?"Closed by owner":"Owner closure on this day")}</p>)}
 <h2>{total?total+" "+tr("matching units"):tr("No matching units. Try another city or choose all sports.")}</h2>
 <ul className={"unit-list found "+c.view}>{items.map(({u,km,count,choice,partners},i)=><li className="card" data-resource={u.resource_id} key={u.resource_id}>
 <div className="unit-city">{c.view==="map"&&(i+1)+". "}{u.city} · {u.profile.area} {u.is_demo&&"DEMO"}</div>
 <h3>{u.venue}</h3><p>{u.unit} · {u.sport_label??tr("Sport not specified")}</p>
 {u.profile.gallery.length?<Photos images={u.profile.gallery}/>:<SportScene id={u.sport_id}/>}
 <p>{u.reviews.count?u.reviews.overall+" / 5 · "+u.reviews.count+" "+tr("Verified reviews"):tr("No approved reviews yet.")} · {km===null?tr("Distance unknown"):km.toFixed(1)+" km"}</p>
 <p>{u.profile.facilities.join(" · ")}</p>
 {u.visits>0&&<p>{u.visits} {tr("verified visits in 30 days")}</p>}
 {choice?<><strong>{choice.at} · {u.minutes} min · {money(choice.price)}</strong><p>{count} {tr("matching units at this time. Rechecked on hold.")}</p>
 {choice.changeable&&<p>{tr("Cancellation deadline (minutes before play)")} · {u.hours}. {tr("Cancel by the deadline and owe nothing. Any amount collected is due back from the venue, including the service fee. Bookey does not send the refund.")}</p>}</>:<Rates u={u}/>}
 <p>{u.pay?tr("Instant confirmation · Pay at venue"):tr("Booking unavailable")}</p>
 <Favourite venue={u.profile.id}/>
 <div className="discovery-actions"><a className="discovery-link" href={"/venue/"+u.resource_id+"?"+params(c)}>{tr("View venue details")}</a>
 {choice&&+c.units===2&&partners.map(other=><a key={other.resource_id} className="discovery-link" href={planUrl(u,c,choice.at,other)}>Book together · {u.unit} + {other.unit} · {choice.at}</a>)}
 {choice&&+c.units===1&&<a className="discovery-link" href={planUrl(u,c,choice.at)}>Weekly, split or voucher</a>}
 {+c.units===1&&<a className="discovery-link" href={reserve(u,c,choice)}>{tr("Choose a slot")}</a>}</div>
 </li>)}</ul>
 {pages>1&&<nav className="find-links">{page>1&&<a onClick={switchView} href={"/search?"+params(c,{page:String(page-1)})}>{tr("Previous")}</a>}
 {page} / {pages}{page<pages&&<a onClick={switchView} href={"/search?"+params(c,{page:String(page+1)})}>{tr("Next")}</a>}</nav>}
 </>}
 </>;
}
