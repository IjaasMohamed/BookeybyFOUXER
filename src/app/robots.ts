import type {MetadataRoute} from "next";
import {publicOrigin} from "@/lib/public-index";
export const dynamic="force-dynamic";

export default function robots():MetadataRoute.Robots{
 const origin=publicOrigin();
 if(!origin)return {rules:{userAgent:"*",disallow:"/"}};
 return {rules:{userAgent:"*",allow:"/",disallow:["/account","/business","/admin","/api","/ticket","/manage","/reserve","/offline.html"]},
  sitemap:origin+"/sitemap.xml"};
}
