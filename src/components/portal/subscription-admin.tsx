"use client";
import {useEffect, useReducer, useState} from "react";
import {billingDate, billingMonth, currentColomboDate, type AssignmentReview, type DraftResult, type IssuedInvoice, type PartialMonth, type PlanVersion} from "@/lib/billing-view";
import {formatLkrMinor, lkrInput} from "@/lib/pricing";
import {Field, Form, portal, type Business} from "./forms";
import {InvoiceView, Statement} from "./invoice-view";

const fallback = new Map<string, string>();
function read(key: string) {
  try { return sessionStorage.getItem(key) ?? fallback.get(key); }
  catch { return fallback.get(key); }
}
function write(key: string, value: string | null) {
  if (value === null) fallback.delete(key); else fallback.set(key, value);
  try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value); }
  catch { /* The database still enforces unique invoice issuance. */ }
}
function newPlan(actor: string) {
  const key = "bookey-new-subscription-plan:" + actor;
  const id = read(key) ?? crypto.randomUUID();
  write(key, id);
  return {key, id};
}
async function billingWrite<T>(actor: string, scope: string, action: string, values: object) {
  const key = ["bookey-subscription-request", actor, action, scope].join(":");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(values)));
  const fingerprint = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
  const saved = read(key);
  let operation: string = crypto.randomUUID();
  if (saved) {
    try {
      const previous = JSON.parse(saved);
      if (previous.fingerprint === fingerprint && typeof previous.operation === "string") operation = previous.operation;
    } catch { /* An invalid local receipt is replaced. */ }
  }
  const serialized = JSON.stringify({operation, fingerprint});
  write(key, serialized);
  const response = await portal<T>(action, {...values, operation});
  if (read(key) === serialized) write(key, null);
  return response;
}
function mergePlans(current: PlanVersion[] | null, received: PlanVersion[]) {
  const latest = new Map<string, PlanVersion>();
  for (const plan of [...(current ?? []), ...received]) {
    if ((latest.get(plan.planId)?.revision ?? 0) < plan.revision) latest.set(plan.planId, plan);
  }
  return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function PlanEditor({actor, plans, onSaved}: {actor: string; plans: PlanVersion[]; onSaved: (version: PlanVersion) => void}) {
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("");
  const plan = plans.find(item => item.planId === selected);
  return <section aria-label="Monthly plan editor"><h3>Monthly plans</h3>
    {plans.length === 0 && <p>No monthly plans have been configured.</p>}
    <label>Plan to edit<select aria-label="Plan to edit" value={selected} onChange={event => {setSelected(event.target.value); setMessage("");}}>
      <option value="">Create a plan</option>{plans.map(item => <option key={item.planId} value={item.planId}>{item.name}</option>)}
    </select></label>
    <Form key={selected + ":" + (plan?.revision ?? 0)} fail={setMessage} button={plan ? "Save plan version" : "Create monthly plan"} submit={async fields => {
      const candidate = plan ? null : newPlan(actor);
      const planId = plan?.planId ?? candidate!.id;
      const saved = await billingWrite<PlanVersion>(actor, planId, "saveBillingPlan", {plan: planId, expectedRevision: plan?.revision ?? 0,
        name: fields.name, effectiveMonth: fields.month, monthlyAmount: fields.amount, dueDays: Number(fields.due), graceDays: Number(fields.grace)});
      onSaved(saved);
      setSelected(saved.planId);
      setMessage("Plan version " + saved.revision + " saved.");
      if (candidate && read(candidate.key) === candidate.id) write(candidate.key, null);
    }}>
      <Field name="name" label="Plan name" defaultValue={plan?.name}/>
      <Field name="month" label="Effective month" type="month" defaultValue={plan?.effectiveMonth.slice(0, 7) ?? currentColomboDate().slice(0, 7)}/>
      <Field name="amount" label="Monthly price (LKR)" inputMode="decimal" defaultValue={plan ? lkrInput(plan.monthlyMinor) : ""}/>
      <Field name="due" label="Days from issue to due date" type="number" min="0" max="365" step="1" defaultValue={plan ? String(plan.dueDays) : ""}/>
      <Field name="grace" label="Grace days after due date" type="number" min="0" max="365" step="1" defaultValue={plan ? String(plan.graceDays) : ""}/>
    </Form>
    <p role="status">{message}</p>
  </section>;
}

type AssignmentInput = {business: string; plan: string; effectiveOn: string; partialMonth: PartialMonth};
function AssignmentEditor({actor, business, plans, refresh}: {actor: string; business: string; plans: PlanVersion[]; refresh: () => void}) {
  const [proposal, setProposal] = useState<{input: AssignmentInput; review: AssignmentReview} | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function confirm() {
    if (!proposal) return;
    setSaving(true); setMessage("");
    try {
      await billingWrite(actor, business, "assignBillingPlan", {...proposal.input, review: proposal.review.review});
      setProposal(null); refresh(); setMessage("Subscription assignment saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "The assignment could not be saved."); }
    finally { setSaving(false); }
  }
  return <section aria-label="Subscription assignment"><h3>Assign a plan</h3>
    {plans.length === 0 ? <p>Create a monthly plan first.</p> : <>
      <div onChange={() => {setProposal(null); setMessage("");}}>
        <Form button="Review assignment" fail={setMessage} submit={async fields => {
          const input: AssignmentInput = {business, plan: fields.plan, effectiveOn: fields.effective, partialMonth: fields.partial as PartialMonth};
          const review = await portal<AssignmentReview>("reviewBillingAssignment", input);
          setProposal({input, review});
        }}>
          <label>Subscription plan<select aria-label="Subscription plan" name="plan" required defaultValue="">
            <option value="">Choose a plan</option>{plans.map(plan => <option key={plan.planId} value={plan.planId}>{plan.name}</option>)}
          </select></label>
          <Field name="effective" label="Assignment effective date" type="date" min={currentColomboDate()} defaultValue={currentColomboDate()}/>
          <label>When starting partway through a month<select aria-label="First-month charge" name="partial" required defaultValue="">
            <option value="">Choose how to bill the first month</option>
            <option value="full_month">Charge the full monthly price</option><option value="next_month">Start this plan’s charges next month</option>
          </select></label>
        </Form>
      </div>
      {proposal && <article className="subscription-review" aria-label="Assignment review"><h4>Review assignment</h4>
        <p>{proposal.review.plan.name} · <span className="invoice-money">{formatLkrMinor(proposal.review.plan.monthlyMinor)}</span> per month.</p>
        <dl className="invoice-dates">
          <div><dt>Effective date</dt><dd>{billingDate(proposal.review.effectiveOn)}</dd></div>
          <div><dt>First billed month</dt><dd>{billingMonth(proposal.review.firstMonth)}</dd></div>
          <div><dt>New plan charge in the starting month</dt><dd>{formatLkrMinor(proposal.review.newPlanStartingMonthMinor)}</dd></div>
          <div><dt>Total subscription charge in the starting month</dt><dd>{formatLkrMinor(proposal.review.startingMonthMinor)}</dd></div>
        </dl>
        <p>Payment is due {proposal.review.plan.dueDays} days after issue, with {proposal.review.plan.graceDays} grace days after the due date.</p>
        <button type="button" disabled={saving} onClick={confirm}>Confirm assignment</button>
      </article>}
    </>}
    <p role="status">{message}</p>
  </section>;
}

function InvoiceEditor({actor, business, refresh}: {actor: string; business: string; refresh: () => void}) {
  const [period, setPeriod] = useState(() => currentColomboDate().slice(0, 7));
  const [result, setResult] = useState<DraftResult | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function review() {
    setBusy(true); setMessage("");
    try { setResult(await portal<DraftResult>("billingDraft", {business, period})); }
    catch (error) { setMessage(error instanceof Error ? error.message : "The invoice draft could not be opened."); }
    finally { setBusy(false); }
  }
  async function issue() {
    if (result?.state !== "draft") return;
    setBusy(true); setMessage("");
    try {
      const saved = await billingWrite<IssuedInvoice>(actor, business + ":" + period, "issueBillingInvoice", {business, period, review: result.review});
      setResult(saved); refresh(); setMessage("Invoice issued.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review the current invoice before trying again."); }
    finally { setBusy(false); }
  }
  return <section aria-label="Monthly invoice issue"><h3>Monthly invoice</h3>
    <label>Invoice month (Colombo)<input type="month" value={period} disabled={busy} onChange={event => {
      setPeriod(event.target.value); setResult(null); setMessage("");
    }}/></label>
    <button type="button" disabled={!period || busy} onClick={review}>Review invoice draft</button>
    {result?.state === "unconfigured" && <p>No subscription applies to this billing month.</p>}
    {(result?.state === "draft" || result?.state === "issued") && <InvoiceView invoice={result}/>}
    {result?.state === "draft" && <button type="button" disabled={busy} onClick={issue}>Issue subscription invoice</button>}
    <p role="status">{message}</p>
  </section>;
}

function BillingWorkspace({actor, businesses}: {actor: string; businesses: Business[]}) {
  const [catalog, includePlans] = useReducer(mergePlans, null);
  const [business, setBusiness] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    portal<PlanVersion[]>("billingPlans").then(result => { if (active) includePlans(result); })
      .catch((error: Error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, []);
  async function refresh() {
    includePlans(await portal<PlanVersion[]>("billingPlans"));
    setMessage("");
  }
  const plans = catalog ?? [];
  const refreshStatement = () => setRevision(value => value + 1);
  return <>
    {message && <p role="alert">{message}</p>}
    {!catalog && !message && <p role="status">Loading subscription plans…</p>}
    {catalog && <PlanEditor actor={actor} plans={plans} onSaved={saved => includePlans([saved])}/>}
    <button type="button" onClick={() => refresh().catch((error: Error) => setMessage(error.message))}>Refresh plans</button>
    <label>Billing business<select aria-label="Billing business" value={business} onChange={event => {setBusiness(event.target.value); setMessage("");}}>
      <option value="">Choose a registered business</option>{businesses.filter(item => item.phase).map(item =>
        <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    {business && catalog && <div key={business}>
      <AssignmentEditor actor={actor} business={business} plans={plans} refresh={refreshStatement}/>
      <InvoiceEditor actor={actor} business={business} refresh={refreshStatement}/>
      <Statement business={business} revision={revision}/>
    </div>}
  </>;
}

export function SubscriptionAdmin({actor, businesses}: {actor: string; businesses: Business[]}) {
  const [open, setOpen] = useState(false);
  return <details className="subscription-admin" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Subscriptions and invoices</summary>
    {open && <BillingWorkspace actor={actor} businesses={businesses}/>}
  </details>;
}
