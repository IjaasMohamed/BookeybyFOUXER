import {describe,expect,it} from "vitest";
import {countdown,dateLocale,displayError,language,matches,phrase} from "@/i18n/messages";

describe("language boundaries",()=>{
 it("allows only supported cookies and keeps English fallback",()=>{
  for(const value of [undefined,"__proto__","ta-LK","en<script>"])expect(language(value)).toBe("en");
  expect(phrase("si","Booking terms in English")).toBe("Booking terms in English");
  expect(displayError("invalid_transition")).toBe("Request unsuccessful");
 });
 it("checks plural forms and safe numeric interpolation",()=>{
  expect(matches("en",1)).toBe("1 matching unit");
  expect(matches("en",0)).toBe("0 matching units");
  for(const invalid of [-1,1.1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
   expect(()=>matches("si",invalid)).toThrow();
   expect(()=>countdown("ta",invalid)).toThrow();
  }
 });
 it.each(["en","si","ta"] as const)("retains count, duration and Colombo day in %s",locale=>{
  expect(matches(locale,2)).toContain("2");
  expect(countdown(locale,599).match(/\d+/g)).toEqual(["9","59"]);
  const day=new Intl.DateTimeFormat(dateLocale(locale),{timeZone:"Asia/Colombo",day:"numeric"});
  expect(day.format(new Date("2030-01-06T18:30Z"))).toBe("7");
 });
});
