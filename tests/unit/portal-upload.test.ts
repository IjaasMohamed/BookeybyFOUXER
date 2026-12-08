import {expect,it} from "vitest";
import {mediaLimit,mediaType} from "@/lib/portal/upload";
it("limits uploads by signature, bucket purpose and actual size",()=>{
 const pdf=Uint8Array.from([37,80,68,70,45]),png=Uint8Array.from([137,80,78,71,13,10,26,10]);
 expect(mediaType(pdf,true)).toBe("application/pdf");expect(mediaType(pdf,false)).toBeNull();
 expect(mediaType(png,false)).toBe("image/png");expect(mediaType(png,true)).toBeNull();
 expect(mediaType(Uint8Array.from([255,216,255]),false)).toBe("image/jpeg");
 expect(mediaType(new Uint8Array(mediaLimit+1),false)).toBeNull();
 expect(mediaType(new TextEncoder().encode("<html>"),false)).toBeNull();
});
