import {z} from "zod";
import sports from "@/data/sports.json";
import type {Unit} from "./discovery";
const num=(max:number)=>z.string().regex(/^[1-9]\d*$/).refine(n=>Number(n)<=max);
const optional=(schema:z.ZodString|z.ZodType<string>)=>z.union([z.literal(""),schema]).default("");
const money=z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const fields=z.object({
 destination:z.string().trim().max(160).default(""),sport:optional(z.string().refine(v=>Object.hasOwn(sports,v))),
 day:optional(z.iso.date().refine(v=>v>="2000-01-01"&&v<"2100")),at:optional(z.iso.time({precision:-1})),
 minutes:optional(num(1440)),players:num(10000).default("1"),teams:optional(num(10000)),units:num(100).default("1"),
 minPrice:optional(money),maxPrice:optional(money),rating:optional(num(5)),facility:z.string().trim().max(80).default(""),
 km:optional(num(20000)),cancel:optional(z.literal("1")),pay:optional(z.literal("1")),open:optional(z.literal("1")),
 period:z.enum(["","morning","afternoon","evening"]).default(""),
 sort:z.enum(["top","price","rating","distance","popularity"]).default("top"),
 view:z.enum(["list","grid","map"]).default("list"),page:num(10000).default("1")
}).refine(x=>
 (!x.maxPrice||+x.maxPrice>=+x.minPrice)&&+x.teams<=+x.players&&(!x.at||!x.period||period(x.at)===x.period));
export const query=fields.refine(x=>x.day||!(x.at||x.minutes||x.period||x.cancel||+x.units>1||x.minPrice||x.maxPrice||x.sort==="price"));
// Form recovery only. Inventory still requires the complete query.
export function missingDateCriteria(params:Params){
 const result=fields.safeParse(params);
 if(result.success&&result.data.at&&!result.data.day)return result.data;
}
export type Criteria=z.infer<typeof query>;
export type Params=Record<string,string|string[]|undefined>;
export type Position={latitude:number|null;longitude:number|null};
export type Choice={at:string;base:string;price:string;fee:string;changeable:boolean;revision:string};
export type Listing=Unit&{
 profile:Position&{id:string;area:string;facilities:string[];gallery:{id:string;alt:string}[];policy:string};
 times:Choice[];capacity:number;min:number;max:number;step:number;minutes:number;hours:number;closed:boolean;open:boolean;
 pay:boolean;visits:number;reviews:{overall:number|null;count:number};rates:{price:number;basis:string;category:string}[]
};
export function params(c:Criteria,patch:Partial<Criteria>={}){
 const defaults=query.parse({});
 return new URLSearchParams(Object.entries({...c,...patch}).filter(([k,v])=>v&&defaults[k as keyof Criteria]!==v));
}
export function reserve(row:Listing,c:Criteria,t?:Choice){
 const p=new URLSearchParams({resource:row.resource_id});
 if(c.day){p.set("day",c.day);p.set("minutes",String(row.minutes));p.set("slots",String(row.minutes/row.step));}
 if(t)p.set("at",t.at);
 if(+c.players>1||c.day)p.set("players",c.players);
 if(c.teams)p.set("teams",c.teams);
 return "/reserve?"+p;
}
export function planUrl(u:Listing,c:Criteria,at:string,second?:Listing){
 return "/reserve/plan?"+new URLSearchParams({units:[u.resource_id,...(second?[second.resource_id]:[])].join(","),
  start:c.day+"T"+at,minutes:String(u.minutes),slots:String(u.minutes/u.step),players:c.players,teams:c.teams});
}
function period(at:string){return at<"12:00"?"morning":at<"17:00"?"afternoon":"evening";}
export function located(p:Position):p is {latitude:number;longitude:number}{
 return p.latitude!==null&&p.longitude!==null&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
}
function distance(a:Position|undefined,b:Position){
 if(!a||!located(a)||!located(b))return null;
 const rad=Math.PI/180;
 const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function compare(rows:Listing[],c:Criteria,origin?:Position){
 const stock=new Map<string,Set<string>>();
 const key=(u:Listing,t:Choice)=>[u.profile.id,u.sport_id,u.minutes,t.at].join("/");
 const candidates=rows.flatMap(u=>{
  const km=distance(origin,u.profile);
  if((c.pay&&!u.pay)||(c.km&&(km===null||km>+c.km))||(c.open&&!u.open)||(c.rating&&(u.reviews.overall??0)<+c.rating)||
    (c.facility&&!u.profile.facilities.some(x=>x.toLowerCase()===c.facility.toLowerCase()))||u.capacity<+c.players)return [];
  const choices=u.times.filter(t=>(!c.at||c.at===t.at)&&(!c.period||period(t.at)===c.period)&&(!c.cancel||t.changeable)
   &&+t.price>=Math.round(+c.minPrice*100)&&(!c.maxPrice||+t.price<=Math.round(+c.maxPrice*100)));
  for(const t of choices){
   const id=key(u,t),units=stock.get(id)??new Set<string>();
   units.add(u.resource_id);stock.set(id,units);
  }
  return [{u,km,choices}];
 });
 const results=candidates.flatMap(({u,km,choices})=>{
  const eligible=choices.filter(t=>stock.get(key(u,t))!.size>=+c.units);
  if(c.sort==="price")eligible.sort((a,b)=>+a.price- +b.price);
  const choice=eligible[0];
  if(c.day&&!choice)return [];
  const count=choice?stock.get(key(u,choice))!.size:0;
  const score=({top:-(u.reviews.overall??0)*u.reviews.count/(u.reviews.count+5),rating:-(u.reviews.overall??0),
   price:choice?+choice.price:Infinity,popularity:-u.visits,distance:km??Infinity})[c.sort];
  const partners=choice&&+c.units===2?candidates.filter(x=>x.u.resource_id!==u.resource_id&&x.choices.some(t=>key(x.u,t)===key(u,choice))).map(x=>x.u):[];
  return [{u,km,choice,count,score,partners}];
 }).sort((a,b)=>a.score-b.score||a.u.resource_id.localeCompare(b.u.resource_id));
 const pages=Math.max(1,Math.ceil(results.length/8)),page=Math.min(+c.page,pages);
 return {page,pages,total:results.length,items:results.slice((page-1)*8,page*8),closed:candidates.filter(x=>x.u.closed)};
}
