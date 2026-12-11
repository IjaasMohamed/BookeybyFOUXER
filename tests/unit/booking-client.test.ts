import {afterEach,expect,it,vi} from "vitest";
import {bookingAction,money,privateManageLink,remember} from "@/lib/booking/client";
afterEach(()=>vi.unstubAllGlobals());
it("keeps capabilities in tab storage and fragments and preserves action identity",async()=>{
 const setItem=vi.fn(),fetcher=vi.fn().mockResolvedValue(Response.json({booking:{id:"fixture",state:"confirmed"}}));
 vi.stubGlobal("sessionStorage",{setItem});vi.stubGlobal("fetch",fetcher);
 const c={id:"fixture",token:"a".repeat(43)};remember(c);
 expect(setItem).toHaveBeenCalledWith("bookey-ticket-fixture",JSON.stringify(c));
 const link=new URL(privateManageLink(c),"https://example.invalid");
 expect(link.search).toBe("");expect(new URLSearchParams(link.hash.slice(1)).get("key")).toBe(c.token);
 expect(await bookingAction(c,"move","request",{resource:"target",slots:2})).toEqual({id:"fixture",state:"confirmed"});
 const [,options]=fetcher.mock.calls[0];expect(options.headers.Authorization).toBe("Bearer "+c.token);
 expect(options.headers["Idempotency-Key"]).toBe("request");
 expect(JSON.parse(options.body)).toEqual({action:"move",id:"fixture",resource:"target",slots:2});
 expect(money(123450)).toContain("1,234.50");
});
it("handles server conflicts and expired holds without inventing success",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({error:"slot_conflict"},{status:409}))
  .mockResolvedValueOnce(Response.json({booking:{state:"expired"}},{status:410}));
 vi.stubGlobal("fetch",fetcher);const c={id:"fixture",token:"b".repeat(43)};
 await expect(bookingAction(c,"move","one")).rejects.toThrow("slot_conflict");
 expect(await bookingAction(c,"ticket","two")).toEqual({state:"expired"});
});
