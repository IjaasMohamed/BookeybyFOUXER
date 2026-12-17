export const dynamic="force-dynamic";
import {SportScene} from "@/components/sport-scene";
import {Editorial} from "@/components/editorial";
import {PublicReviews} from "@/components/community/ratings";
import {Favourite} from "@/components/customer-actions";
import Image from "next/image";
import Link from "next/link";
import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {formatLkrMinor} from "@/lib/pricing";
type Profile={sportId?:string|null;sportLabel?:string|null;id:string;name:string;city:string;description:string;address:string;area:string;latitude:number|null;longitude:number|null;
 facilities:string[];rules:string;cancellationDisclosure:string;profileComplete:boolean;demo:boolean;
 deposit:{kind:"none"|"fixed"|"percent";value:number;onlineCollection:false};gallery:{id:string;alt:string;cover:boolean}[]};
export default async function VenuePage({params}:{params:Promise<{resource:string}>}){
 const parsed=z.uuid().safeParse((await params).resource);let profile:Profile|null=null,unavailable=false;
 if(parsed.success){try{profile=await bookingQuery<Profile|null>("venueProfile",[parsed.data]);}catch{unavailable=true;}}
 if(!profile||!parsed.success)return <main id="main" tabIndex={-1} className="frame information"><h1>Venue profile</h1><p>{unavailable?"Venue information is temporarily unavailable. Please try again.":"This venue is not currently available to view."}</p><Link href="/search">Find a venue</Link></main>;
 return <main id="main" tabIndex={-1} className="frame information venue-profile"><h1>{profile.name}</h1>
  <div className="venue-sport"><SportScene id={profile.sportId}/><strong>{profile.sportLabel??"Sport not specified"}</strong></div>
  <Editorial key={parsed.data} resource={parsed.data}/>
  {profile.demo&&<p className="demo-note">DEMO · Synthetic venue information</p>}
  {!profile.profileComplete&&<p role="status">The venue has not completed its profile. Some details are not yet supplied.</p>}
  <p>{profile.city}{profile.area?" · "+profile.area:""}</p>
  {profile.gallery.length>0?<section aria-label="Venue photos" className="public-gallery">{profile.gallery.map(photo=><Image key={photo.id} unoptimized src={"/api/gallery/"+photo.id} alt={photo.alt} width={960} height={600}/>)}</section>:<p>No venue photos supplied.</p>}
  <section><h2>About the venue</h2><p>{profile.description||"Description not supplied."}</p></section>
  <section><h2>Location</h2><p>{profile.address||"Street address not supplied."}</p>
   {profile.latitude!==null&&profile.longitude!==null?<p>Coordinates: {profile.latitude}, {profile.longitude}. <a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(profile.latitude+","+profile.longitude)} target="_blank" rel="noreferrer">Open location in maps</a></p>:<p>Map location not supplied.</p>}
  </section>
  <section><h2>Facilities</h2>{profile.facilities.length?<ul>{profile.facilities.map(item=><li key={item}>{item}</li>)}</ul>:<p>Facilities not supplied.</p>}</section>
  <section><h2>House rules</h2><p>{profile.rules||"House rules not supplied."}</p></section>
  <section><h2>Cancellation information</h2><p>{profile.cancellationDisclosure||"Additional venue terms not supplied. Review the booking&apos;s recorded change deadline before confirming."}</p></section>
  <section><h2>Payment at the venue</h2><p>Bookey does not collect an online payment for this reservation.</p>
   {profile.deposit.kind==="none"?<p>No deposit preference has been configured.</p>:<p>The venue&apos;s deposit preference is {profile.deposit.kind==="fixed"?formatLkrMinor(profile.deposit.value):(profile.deposit.value/100).toFixed(2)+"%"}. Confirm arrangements with the venue; this is not a payment record.</p>}
  </section>
  <Favourite venue={profile.id}/>
  <PublicReviews unit={parsed.data}/>
  <Link className="button button-primary" href={"/reserve?resource="+parsed.data}>Choose a slot</Link>
 </main>;
}
