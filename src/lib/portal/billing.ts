import "server-only";
import {z} from "zod";
import {company} from "@/config/company";
import {parseLkrMinor} from "@/lib/pricing";
import {PortalError, transaction, type Actor} from "./server";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).transform(value => value + "-01");
const review = z.string().regex(/^[0-9a-f]{64}$/);
const amount = z.string().transform((value, context) => {
  try {
    return parseLkrMinor(value, {allowZero: true});
  } catch {
    context.addIssue({code: "custom", message: "Enter a nonnegative LKR amount with up to two decimal places."});
    return z.NEVER;
  }
});
const assignment = {
  business: z.uuid(), plan: z.uuid(), effectiveOn: z.iso.date(),
  partialMonth: z.enum(["full_month", "next_month"])
};
const inputs = z.discriminatedUnion("action", [
  z.strictObject({action: z.literal("billingPlans")}),
  z.strictObject({action: z.literal("saveBillingPlan"), plan: z.uuid(), operation: z.uuid(),
    expectedRevision: z.number().int().nonnegative(), effectiveMonth: month,
    name: z.string().trim().min(1).max(100), monthlyAmount: amount,
    dueDays: z.number().int().min(0).max(365), graceDays: z.number().int().min(0).max(365)}),
  z.strictObject({action: z.literal("reviewBillingAssignment"), ...assignment}),
  z.strictObject({action: z.literal("assignBillingPlan"), ...assignment, review, operation: z.uuid()}),
  z.strictObject({action: z.literal("billingDraft"), business: z.uuid(), period: month}),
  z.strictObject({action: z.literal("issueBillingInvoice"), business: z.uuid(), period: month, review, operation: z.uuid()}),
  z.strictObject({action: z.literal("billingStatement"), business: z.uuid()}),
  z.strictObject({action: z.literal("billingInvoice"), invoice: z.uuid()})
]);

export const billingActions: readonly string[] = ["billingPlans", "saveBillingPlan", "reviewBillingAssignment",
  "assignBillingPlan", "billingDraft", "issueBillingInvoice", "billingStatement", "billingInvoice"];

export async function billingAction(actor: Actor, access: string, input: unknown) {
  const data = inputs.parse(input);
  if (access !== "admin" && !(access === "business" && (data.action === "billingStatement" || data.action === "billingInvoice"))) {
    throw new PortalError(403, "Access denied");
  }
  return transaction(actor, async db => {
    const query = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0].result;
    switch (data.action) {
      case "billingPlans":
        return query("select bookey_ops.subscription_catalog() as result");
      case "saveBillingPlan":
        return query("select bookey_ops.save_subscription_plan($1,$2,$3,$4,$5,$6,$7,$8) as result",
          [data.plan, data.expectedRevision, data.effectiveMonth, data.name, data.monthlyAmount, data.dueDays, data.graceDays, data.operation]);
      case "reviewBillingAssignment":
        return query("select bookey_ops.review_subscription_assignment($1,$2,$3,$4) as result",
          [data.business, data.plan, data.effectiveOn, data.partialMonth]);
      case "assignBillingPlan":
        return query("select bookey_ops.assign_subscription($1,$2,$3,$4,$5,$6) as result",
          [data.business, data.plan, data.effectiveOn, data.partialMonth, data.review, data.operation]);
      case "billingDraft":
        return query("select bookey_ops.review_subscription_invoice($1,$2) as result", [data.business, data.period]);
      case "issueBillingInvoice":
        return query("select bookey_ops.issue_subscription_invoice($1,$2,$3,$4,$5) as result",
          [data.business, data.period, data.review,
            {name: company.name, phone: company.phone, email: company.email, website: company.website}, data.operation]);
      case "billingStatement":
        return query("select bookey_ops.subscription_statement($1) as result", [data.business]);
      case "billingInvoice":
        return query("select bookey_ops.subscription_invoice($1) as result", [data.invoice]);
    }
  });
}

export const billingErrors: Readonly<Record<string, string>> = {
  billing_operation_conflict: "This saved request belongs to different invoice or plan details.",
  billing_terms_changed: "The subscription terms changed. Refresh and review them again.",
  subscription_period_issued: "An invoice has already been issued for the affected month. Choose a later assignment date or open the issued invoice.",
  subscription_assignment_superseded: "A later effective date already applies to this first invoice month. Choose that effective date or a later billing month.",
  no_effective_subscription_plan: "Choose a month covered by an effective subscription plan.",
  registered_business_required: "Choose a registered business for subscription billing.",
  invalid_subscription_assignment: "Choose today or a future effective date and how to bill the first month.",
  invalid_subscription_terms: "Check the monthly amount, effective month, due days and grace days.",
  billing_draft_changed: "The invoice draft changed. Review its current terms and total before issuing it."
};
