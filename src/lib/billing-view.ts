import {formatLkrMinor} from "@/lib/pricing";

export type PlanVersion = {
  id: string; planId: string; revision: number; effectiveMonth: string;
  name: string; monthlyMinor: number; dueDays: number; graceDays: number;
};
export type PartialMonth = "full_month" | "next_month";
export type AssignmentReview = {
  businessId: string; effectiveOn: string; firstMonth: string; partialMonth: PartialMonth;
  startingMonthMinor: number; newPlanStartingMonthMinor: number; currentRevision: number; plan: PlanVersion; review: string;
};
type InvoiceTerms = {
  assignmentId: string; assignmentRevision: number; effectiveOn: string; firstMonth: string;
  partialMonth: PartialMonth; plan: PlanVersion;
};
type InvoiceLine = {description: string; quantity: number; unitMinor: number; amountMinor: number};
export type SettlementEntry = {
  id: string; kind: "payment" | "reversal" | "void"; amountMinor: number; occurredOn: string;
  method: string | null; reference: string; original: string | null;
};
export function settlementLabel(entry: SettlementEntry) {
  return {payment:"Payment",reversal:"Reversal",void:"Void"}[entry.kind] + " · " + billingDate(entry.occurredOn)
    + (entry.method ? " · " + entry.method.replaceAll("_"," ") : "") + " · " + entry.reference;
}
type InvoiceStatus = "paid" | "partial" | "void" | "unpaid" | "overdue" | "zero_balance";
type Customer = {name: string; contact: string; email: string; city: string; district: string};
type Issuer = {name: string; phone: string; email: string; website: string};
type Amounts = {currency: "LKR"; totalMinor: number; recordedMinor: number; balanceMinor: number};
type Contents = Amounts & {
  businessId: string; customer: Customer; terms: InvoiceTerms; periodStart: string; periodEnd: string;
  issueOn: string; dueOn: string; graceThrough: string; lines: InvoiceLine[];
};
export type InvoiceDraft = Contents & {state: "draft"; review: string; periodStartAt: string; periodEndAt: string};
export type IssuedInvoice = Contents & {state: "issued"; id: string; number: string; issuedAt: string; issuer: Issuer; history: SettlementEntry[]; status: InvoiceStatus};
export type DraftResult = InvoiceDraft | IssuedInvoice | {state: "unconfigured"; businessId: string; periodStart: string; periodEnd: string};
type InvoiceSummary = Pick<IssuedInvoice, "id" | "number" | "periodStart" | "periodEnd" | "dueOn" | "totalMinor" | "recordedMinor" | "balanceMinor" | "history" | "status">;
export type SubscriptionStatement = {
  businessId: string; businessName: string; currency: "LKR"; asOf: string; recordedMinor: string; balanceMinor: string;
  periodPlan: {effectiveOn: string; firstMonth: string; plan: PlanVersion} | null;
  assignments: {id: string; revision: number; effectiveOn: string; firstMonth: string; partialMonth: PartialMonth; plan: PlanVersion}[];
  invoices: InvoiceSummary[];
};

const dayLabel = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo"});
const monthLabel = new Intl.DateTimeFormat("en-GB", {month: "long", year: "numeric", timeZone: "Asia/Colombo"});

export function billingDate(date: string) {
  return dayLabel.format(new Date(date + "T12:00:00Z"));
}
export function billingMonth(date: string) {
  return monthLabel.format(new Date(date + "T12:00:00Z"));
}
export function invoicePeriod(start: string, endExclusive: string) {
  const lastDay = new Date(Date.parse(endExclusive + "T12:00:00Z") - 86_400_000);
  return billingDate(start) + " – " + dayLabel.format(lastDay);
}
export function billingStatus(status: InvoiceStatus) {
  return {paid: "Paid", partial: "Partially paid", void: "Void", unpaid: "Unpaid", overdue: "Overdue", zero_balance: "No balance due"}[status];
}
export function invoiceAmounts(record: Amounts) {
  return [
    ["Invoice total", formatLkrMinor(record.totalMinor)],
    ["Recorded payments", formatLkrMinor(record.recordedMinor)],
    ["Balance due", formatLkrMinor(record.balanceMinor)]
  ] as const;
}
export function currentColomboDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(new Date());
  const get = (part: "year" | "month" | "day") => parts.find(item => item.type === part)?.value;
  return [get("year"), get("month"), get("day")].join("-");
}
