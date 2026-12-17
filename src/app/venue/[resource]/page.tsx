export const dynamic="force-dynamic";
import {Copy,Required} from "@/i18n/provider";
import {SportScene} from "@/components/sport-scene";
import {Editorial} from "@/components/editorial";
import {Games} from "@/components/games";
import type {Params} from "@/lib/find";
import {cache} from "react";
import {company} from "@/config/company";
import {canonicalUnits,publicOrigin,social,unlisted} from "@/lib/public-index";
import {PublicReviews,type Summary} from "@/components/community/ratings";
import {PublicAccount} from "@/components/public-account";
import {Favourite} from "@/components/customer-actions";
import Image from "next/image";
import Link from "next/link";
import {z} from "zod";
import {bookingQuery} from "@/lib/booking/gateway";
import {formatLkrMinor} from "@/lib/pricing";
type Profile={sportId?:string|null;sportLabel?:string|null;id:string;name:string;city:string;description:string;address:string;area:string;latitude:number|null;longitude:number|null;
 facilities:string[];rules:string;cancellationDisclosure:string;profileComplete:boolean;demo:boolean;
 deposit:{kind:"none"|"fixed"|"percent";value:number;onlineCollection:false};gallery:{id:string;alt:string;cover:boolean}[]};
type Props={params:Promise<{resource:string}>};
// React cache deduplicates only within this request, including generateMetadata.
const readVenue=cache(async(resource:string)=>{
 const parsed=z.uuid().safeParse(resource);
 let profile:Profile|null=null,unavailable=false,reviews:Summary|undefined,canonical:string|undefined;
 if(parsed.success){
  try{profile=await bookingQuery<Profile|null>("venueProfile",[parsed.data]);}catch{unavailable=true;}
  if(profile){
   const [data,units]=await Promise.all([
    bookingQuery<Summary>("reviews",[parsed.data]).catch(()=>undefined),canonicalUnits(parsed.data)
   ]);
   reviews=data;
   canonical=units[0];
  }
 }
 return {parsed,profile,unavailable,reviews,canonical};
});

export async function generateMetadata({params}:Props){
 const {profile,canonical}=await readVenue((await params).resource);
 if(!profile||!canonical)return unlisted;
 return social("/venue/"+canonical,profile.name+" · "+company.brandName,profile.description||profile.city);
}

function listing(profile:Profile,canonical:string,reviews?:Summary){
 const location=profile.latitude!==null&&profile.longitude!==null;
 return {
  "@context":"https://schema.org","@type":profile.sportId==="futsal"?"SportsActivityLocation":"Place",
  name:profile.name,url:publicOrigin()+"/venue/"+canonical,
  ...(profile.description&&{description:profile.description}),
  ...(profile.address&&{address:{"@type":"PostalAddress",streetAddress:profile.address,addressLocality:profile.city}}),
  ...(location&&{geo:{"@type":"GeoCoordinates",latitude:profile.latitude,longitude:profile.longitude}}),
  ...(reviews?.count&&Number.isFinite(reviews.overall)?{aggregateRating:{"@type":"AggregateRating",
    ratingValue:Number(reviews.overall.toFixed(1)),reviewCount:reviews.count,bestRating:5}}:{})
 };
}

export default async function VenuePage({params,searchParams}:Props&{searchParams:Promise<Params>}){
 const {parsed,profile,unavailable,reviews,canonical}=await readVenue((await params).resource);
 if(!profile||!parsed.success)return <main id="main" tabIndex={-1} className="frame information"><h1><Required en={"Venue profile"}/></h1><p><Required en={unavailable?"Venue information is temporarily unavailable. Please try again.":"This venue is not currently available to view."}/></p><Link href="/search"><Required en={"Find a venue"}/></Link></main>;
 return <main id="main" tabIndex={-1} className="frame information venue-profile"><h1>{profile.name}</h1>
  {canonical&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(listing(profile,canonical,reviews)).replace(/</g,"\\u003c")}}/>}
  <div className="venue-sport"><SportScene id={profile.sportId}/><strong>{profile.sportLabel??"Sport not specified"}</strong></div>
  <nav className="find-links" aria-label="Venue">
   <a href="#overview"><Copy en="Overview"/></a><a href="#games"><Copy en="Games and prices"/></a>
   <a href="#facilities"><Copy en="Facilities"/></a><a href="#rules"><Copy en="House rules"/></a>
   <a href="#reviews"><Copy en="Verified reviews"/></a><a href="#location"><Copy en="Location"/></a>
  </nav>
  <Editorial key={parsed.data} resource={parsed.data}/>
  {profile.demo&&<p className="demo-note"><Copy en={"DEMO · Synthetic venue information"}/></p>}
  {!profile.profileComplete&&<p role="status"><Copy en={"The venue has not completed its profile. Some details are not yet supplied."}/></p>}
  <p>{profile.city}{profile.area?" · "+profile.area:""}</p>
  {profile.gallery.length>0?<section aria-labelledby="gallery-title" className="public-gallery"><h2 className="sr-only" id="gallery-title"><Required en="Venue photos"/></h2>{profile.gallery.map(photo=><Image key={photo.id} unoptimized src={"/api/gallery/"+photo.id} alt={photo.alt} width={960} height={600}/>)}</section>:<p><Copy en={"No venue photos supplied."}/></p>}
  <section id="overview"><h2><Required en={"About the venue"}/></h2><p>{profile.description||"Description not supplied."}</p></section>
  <section id="location"><h2><Required en={"Location"}/></h2><p>{profile.address||"Street address not supplied."}</p>
   {profile.latitude!==null&&profile.longitude!==null?<p>Coordinates: {profile.latitude}, {profile.longitude}. <a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(profile.latitude+","+profile.longitude)} target="_blank" rel="noreferrer"><Copy en={"Open location in maps"}/></a></p>:<p><Copy en={"Map location not supplied."}/></p>}
  </section>
  <section id="facilities"><h2><Required en={"Facilities"}/></h2>{profile.facilities.length?<ul>{profile.facilities.map(item=><li key={item}>{item}</li>)}</ul>:<p>Facilities not supplied.</p>}</section>
  <section id="rules"><h2><Required en={"House rules"}/></h2><p>{profile.rules||"House rules not supplied."}</p></section>
  <section><h2><Required en={"Cancellation information"}/></h2><p>{profile.cancellationDisclosure||"Additional venue terms not supplied. Review the booking&apos;s recorded change deadline before confirming."}</p></section>
  <section><h2><Required en={"Payment at the venue"}/></h2><p><Required en={"Bookey does not collect an online payment for this reservation."}/></p>
   {profile.deposit.kind==="none"?<p><Copy en={"No deposit preference has been configured."}/></p>:<p><Copy en={"The venue's deposit preference is"}/> {profile.deposit.kind==="fixed"?formatLkrMinor(profile.deposit.value):(profile.deposit.value/100).toFixed(2)+"%"}<Copy en={". Confirm arrangements with the venue; this is not a payment record."}/></p>}
  </section>
  <PublicAccount enabled={!!process.env.BOOKEY_CUSTOMER_AUTH}>
  <Favourite venue={profile.id}/>
  <Games resource={parsed.data} venue={profile.id} state={await searchParams}/>
  </PublicAccount>
  <div id="reviews"><PublicReviews unit={parsed.data} data={reviews}/>
  </div>
 </main>;
}
