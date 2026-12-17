"use client";
import {Copy} from "@/i18n/provider";
import Image from "next/image";
import {useEffect,useState} from "react";
type Story={image:string;alt:string;link:string;body:string;venue:string};
export function Editorial({resource}:{resource?:string}){
 const [story,set]=useState<Story|null>(null);
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   try{
    const result=await fetch("/api/editorial"+(resource?"?resource="+resource:""),{cache:"no-store"});
    const item=await result.json();
    if(active)set(item);
   }catch{if(active)set(null);}
  };
  void load();window.addEventListener("pageshow",load);window.addEventListener("focus",load);
  return ()=>{active=false;window.removeEventListener("pageshow",load);window.removeEventListener("focus",load);};
 },[resource]);
 if(!story)return null;
 return <aside className="editorial"><Image src={story.image} alt={story.alt} width="880" height="495"/>
  <div><p className="eyebrow"><Copy en={"DEMO · Venue spotlight"}/></p><h2>{story.venue}</h2><p>{story.body}</p>
   {!resource&&<a href={story.link}>Explore this venue</a>}</div></aside>;
}
