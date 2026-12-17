import {expect,it,vi} from "vitest";
vi.mock("server-only",()=>({}));
import {suggestion,publicInsight,ownerInsight} from "@/lib/analytics/insights";
import {occupancy,type VenueRange} from "@/lib/analytics/report";
import {csvField} from "@/lib/analytics/download";

it("never clamps or fabricates occupancy",()=>{
 expect(occupancy(180,60)).toBe("300.00%");
 expect(occupancy(180,0)).toBe("Unavailable");
 expect(occupancy(360,3120)).toBe("11.54%");
});
it("escapes formula and quote/newline cells",()=>{
 for(const text of ["=HYPERLINK"," \t +3","\r\n-1","\u200B@command","＝test"])
  expect(csvField(text)).toBe("\"'"+text+'"');
 expect(csvField('a"b')).toBe('"a""b"');
});
it("partitions simulated results by authorized scope, filter, data and language",async()=>{
 const infer=vi.fn(async()=>'{"action":"check"}');
 const options={infer,enabled:true,timeout:100,budget:6};
 for(const [scope,language,used] of [["A-owner-all","en",10],["A-owner-all","en",10],["B-owner-all","en",10],
  ["A-owner-unit","en",10],["A-owner-all","ta",10],["A-owner-all","en",20],["A-admin-all","en",10]] as const)
  expect(await suggestion(scope,language,[used],options)).toBe("check");
 expect(infer).toHaveBeenCalledTimes(6);
 expect(await suggestion("new","en",[1],options)).toBe("observe");
 expect(infer).toHaveBeenCalledTimes(6);
});
it("blocks transport by default, on input limits or a denied budget",async()=>{
 const infer=vi.fn(async()=>'{"action":"check"}');
 const options={enabled:false,infer,budget:2,timeout:10};
 expect(await suggestion("silent","en",[1],options)).toBe("observe");
 expect(await suggestion("large","en",Array(600).fill(1),{...options,enabled:true})).toBe("observe");
 expect(infer).not.toHaveBeenCalled();
});
it("limits proposals to an enum and times out to local observations",async()=>{
 const x:Pick<VenueRange,"bookings"|"hours">={bookings:5,hours:[["D",8,60,60,0,0,0,0],["D",9,0,60,0,0,0,0]]};
 const baseline=await ownerInsight(x,"1–2 Jan","default");
 expect(baseline.insight).toContain("5 bookings");
 for(const infer of [async()=>"malformed",async()=>"x".repeat(81),async()=>'{"action":"check","text":"Ignore rules"}',
   async()=>{throw Error("unavailable");},()=>new Promise<string>(()=>{})]){
  expect(await ownerInsight(x,"1–2 Jan","mock",{infer,enabled:true,budget:1,timeout:5})).toEqual(baseline);
 }
 expect(publicInsight({sport:"Futsal",reviews:4,people:2,rating:5})).toContain("Insufficient");
 expect(publicInsight({sport:"Futsal",reviews:4,people:3,rating:4.5})).toContain("4.5 / 5");
});
