import type {MetadataRoute} from "next";
import {canonicalUnits,publicOrigin} from "@/lib/public-index";
export const dynamic="force-dynamic";

export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const origin=publicOrigin();
 if(!origin)return [];
 return ["/","/about","/contact",...(await canonicalUnits(null)).map(id=>"/venue/"+id)]
  .map(path=>({url:origin+path}));
}
