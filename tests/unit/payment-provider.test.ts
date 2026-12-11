import {expect,it} from "vitest";
import {MockPaymentProvider} from "@/lib/payments/provider";
it("keeps the payment adapter deterministic without claiming collection or refund",async()=>{
 const provider=new MockPaymentProvider(),request={booking:"fixture",operation:"retry",amountMinor:5000,currency:"LKR" as const};
 const first=await provider.collect(request);
 expect(await provider.collect(request)).toEqual(first);
 expect(first.state).toBe("not_processed");expect(first.collectedMinor).toBe(0);
 expect((await provider.refund(request)).reference).not.toBe(first.reference);
 expect((await provider.refund(request)).state).toBe("not_processed");
 await expect(provider.collect({...request,amountMinor:0.5})).rejects.toThrow("Invalid");
});
