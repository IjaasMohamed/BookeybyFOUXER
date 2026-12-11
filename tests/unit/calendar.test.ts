import {describe,expect,it} from "vitest";
import {cash,civilDay,civilMonth,closureLabel,intervalLabel,type Metrics} from "@/components/portal/calendar-types";
describe("calendar presentation boundaries",()=>{
 it("retains exact aggregate minor units above Number.MAX_SAFE_INTEGER and negative cash",()=>{
  expect(cash("9007199254740993").replaceAll(",","")).toBe("LKR 90071992547409.93");
  expect(cash("-12345")).toBe("−LKR 123.45");expect(cash("0")).toBe("LKR 0.00");
 });
 it("navigates civil month/year and leap-day boundaries without host timezone arithmetic",()=>{
  expect(civilMonth("2030-12-31",1)).toBe("2031-01-01");
  expect(civilMonth("2030-01-31",-1)).toBe("2029-12-01");
  expect(civilDay("2032-02-28",1)).toBe("2032-02-29");
  expect(civilDay("2032-02-29",1)).toBe("2032-03-01");
 });
 it("labels Colombo clipping and exact midnight as 24:00",()=>{
  const span={start:"2030-01-07T23:00:00+05:30",end:"2030-01-08T01:00:00+05:30"};
  expect(intervalLabel(span,"2030-01-07")).toBe("23:00–24:00");
  expect(intervalLabel(span,"2030-01-08")).toBe("00:00–01:00");
 });
 it("discloses partial and complete closures without changing configured capacity",()=>{
  const base={openMinutes:840,closedOpenMinutes:120,recordedClosedMinutes:120,blockedMinutes:0} as Metrics;
  expect(closureLabel(base)).toBe("Partial closure recorded");
  expect(closureLabel({...base,closedOpenMinutes:840})).toBe("Closed · all open hours");
  expect(closureLabel({...base,openMinutes:0})).toBe("Closed · no open hours");
 });
});
