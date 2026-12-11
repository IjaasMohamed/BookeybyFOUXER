import {describe,expect,it} from "vitest";
import {formatLkrMinor,lkrInput,parseLkrMinor,MAX_RATE_MINOR,MAX_QUOTE_MINOR} from "@/lib/pricing";

describe("ordinary LKR configuration amounts",()=>{
 it("converts decimal text exactly without floating multiplication",()=>{
  for(const [input,minor] of [["1200",120000],["300.00",30000],["125.50",12550],["100.01",10001],["0.01",1],["  12.5  ",1250]] as const)
   expect(parseLkrMinor(input)).toBe(minor);
  expect(parseLkrMinor("21474836.47")).toBe(MAX_RATE_MINOR);
  expect(parseLkrMinor("0",{allowZero:true})).toBe(0);
 });
 it.each(["", "0", "-1", "+1", ".50", "1.", "1.001", "1e2", "1,000", "Infinity", "NaN", "21474836.48", "1000000000000"])("rejects invalid or out-of-range input %s",input=>{
  expect(()=>parseLkrMinor(input)).toThrow();
 });
 it("does not accept a JavaScript number as configuration money",()=>{
  expect(()=>parseLkrMinor(100.01)).toThrow();
  expect(()=>parseLkrMinor("1",{maxMinor:1.5})).toThrow();
 });
 it("formats exact cents even near the JSON-safe integer boundary",()=>{
  expect(lkrInput(10001)).toBe("100.01");
  expect(lkrInput(MAX_QUOTE_MINOR)).toBe("90071992547409.91");
  expect(formatLkrMinor("9007199254740991")).toBe("LKR\u00a090,071,992,547,409.91");
  expect(formatLkrMinor(-1)).toBe("−LKR\u00a00.01");
  expect(()=>lkrInput(-1)).toThrow();
  expect(()=>formatLkrMinor("1.25")).toThrow();
  expect(()=>formatLkrMinor(Number.MAX_SAFE_INTEGER+1)).toThrow();
 });
});
