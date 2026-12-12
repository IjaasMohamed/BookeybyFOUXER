import {cookies} from "next/headers";
import {z} from "zod";
import {billingAction} from "@/lib/portal/billing";
import {invoicePrintHeaders, invoicePrintHtml} from "@/lib/portal/invoice-print";
import {identify, PortalError, state} from "@/lib/portal/server";
import type {IssuedInvoice} from "@/lib/billing-view";

export const dynamic = "force-dynamic";
function failure(message: string, status: number) {
  return new Response(message, {status, headers: {...invoicePrintHeaders, "Content-Type": "text/plain; charset=utf-8"}});
}

export async function GET(_request: Request, context: {params: Promise<{invoice: string}>}) {
  const {invoice} = await context.params;
  if (!z.uuid().safeParse(invoice).success) return failure("Invoice unavailable.", 404);
  try {
    const token = (await cookies()).get("bookey_portal")?.value;
    const actor = await identify(token);
    const access = await state(actor);
    if (!["admin","business","finance"].includes(access)) return failure("Access denied.", 403);
    const data: IssuedInvoice = await billingAction(actor, access, {action: "billingInvoice", invoice});
    return new Response(invoicePrintHtml(data), {headers: {...invoicePrintHeaders, "Content-Type": "text/html; charset=utf-8"}});
  } catch (error) {
    if (error instanceof PortalError) return failure(error.message, error.status);
    const code = (error as {code?: string}).code;
    if (code === "BK403" || code === "42501") return failure("Access denied.", 403);
    return failure("The invoice could not be opened. Try again.", 503);
  }
}
