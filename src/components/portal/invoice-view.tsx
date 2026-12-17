"use client";
import {useWords,Copy,Feedback,Required} from "@/i18n/provider";
import {useEffect, useState} from "react";
import {billingDate, billingMonth, billingStatus, settlementLabel, invoiceAmounts, invoicePeriod, type InvoiceDraft, type IssuedInvoice, type SubscriptionStatement} from "@/lib/billing-view";
import {formatLkrMinor} from "@/lib/pricing";
import {portal} from "./forms";
import {CompanyLinks} from "@/components/public-shell";
import {company} from "@/config/company";

export function InvoiceView({invoice}: {invoice: InvoiceDraft | IssuedInvoice}) {
  const tr=useWords();
  return <article className="subscription-invoice" aria-label={invoice.state === "issued" ? "Issued subscription invoice" : "Subscription invoice draft"}>
    <header><h4>{invoice.state === "issued" ? invoice.number : "Invoice draft"}</h4>
      <p>{invoice.customer.name}</p>
      {invoice.state === "issued" && <p>{billingStatus(invoice.status)}</p>}
    </header>
    {invoice.state === "issued" && <details className="invoice-parties"><summary>Billing identities</summary>
      <dl><div><dt>Issued by</dt><dd>{invoice.issuer.name}<br/><span data-contact>{invoice.issuer.phone} · {invoice.issuer.email}<br/>{invoice.issuer.website}</span></dd></div>
        <div><dt>Billed to</dt><dd>{invoice.customer.name}<br/><span data-contact>{invoice.customer.contact} · {invoice.customer.email}<br/>{invoice.customer.city}, {invoice.customer.district}</span></dd></div></dl>
    </details>}
    <dl className="invoice-dates">
      <div><dt><Copy en={"Billing period · Colombo"}/></dt><dd>{invoicePeriod(invoice.periodStart, invoice.periodEnd)}</dd></div>
      <div><dt>{invoice.state === "issued" ? "Issued" : "Issue date"}</dt><dd>{billingDate(invoice.issueOn)}</dd></div>
      <div><dt>Due date</dt><dd>{billingDate(invoice.dueOn)}</dd></div>
      <div><dt>Grace through</dt><dd>{billingDate(invoice.graceThrough)}</dd></div>
    </dl>
    <div className="invoice-mobile-lines"><h5>Subscription charges</h5>
      {invoice.lines.map((line,index)=><dl key={index}>
        <div><dt>Description</dt><dd>{line.description}</dd></div>
        <div><dt>Qty</dt><dd>{line.quantity}</dd></div>
        <div><dt>Unit price</dt><dd className="invoice-money">{formatLkrMinor(line.unitMinor)}</dd></div>
        <div><dt>Amount</dt><dd className="invoice-money">{formatLkrMinor(line.amountMinor)}</dd></div>
      </dl>)}
    </div>
    <table className="invoice-lines"><caption>Subscription charges</caption>
      <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
      <tbody>{invoice.lines.map((line, index) => <tr key={index}><td>{line.description}</td><td>{line.quantity}</td><td>{formatLkrMinor(line.unitMinor)}</td><td>{formatLkrMinor(line.amountMinor)}</td></tr>)}</tbody>
    </table>
    <dl className="invoice-amounts">{invoiceAmounts(invoice).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {invoice.state === "issued" && invoice.history.length>0 && <section className="settlement-history" aria-label={tr("Payment history")}>
      <h5><Required en={"Payment history"}/></h5>
      <ol>{invoice.history.map(entry=><li key={entry.id}>{settlementLabel(entry)}
        {entry.original && <> · reverses {invoice.history.find(payment=>payment.id===entry.original)?.reference}</>}
        {entry.kind!=="void" && <strong className="invoice-money">{formatLkrMinor(entry.amountMinor)}</strong>}
      </li>)}</ol>
    </section>}
    {invoice.state === "issued" && <a href={"/business/invoices/" + invoice.id + "/print"} target="_blank" rel="noreferrer">Open printable invoice</a>}
  </article>;
}

function OverdueNotice({data, manualPastDue}: {data: SubscriptionStatement; manualPastDue: boolean}) {
  const overdue = data.invoices.filter(item => item.status === "overdue" && item.balanceMinor > 0);
  if (!overdue.length) return null;
  const total = overdue.reduce((sum, item) => sum + BigInt(item.balanceMinor), BigInt(0));
  return <aside className="subscription-notice" aria-label="Past-due subscription">
    <h3>Subscription past due</h3>
    <p role="status"><strong className="invoice-money">{formatLkrMinor(total)}</strong> overdue</p>
    <ul>{overdue.map(item => <li key={item.id}>
      {billingMonth(item.periodStart)} · Due {billingDate(item.dueOn)}
    </li>)}</ul>
    {!manualPastDue && <>
      <p><Required en={"Contact"}/> {company.name} about your subscription.</p>
      <CompanyLinks/>
    </>}
  </aside>;
}

export function Statement({business, revision = 0, ownerWorkspace}: {
  business: string; revision?: number; ownerWorkspace?: {manualPastDue: boolean};
}) {
  const [data, setData] = useState<SubscriptionStatement | null>(null);
  const [invoice, setInvoice] = useState<IssuedInvoice | null>(null);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let active = true;
    portal<SubscriptionStatement>("billingStatement", {business}).then(result => {
      if (active) { setData(result); setMessage(""); }
    }).catch((error: Error) => {
      if (active) { setData(null); setInvoice(null); setMessage(error.message || "Statement unavailable."); }
    });
    return () => { active = false; };
  }, [business, revision, reload]);
  async function open(id: string) {
    setOpening(true); setMessage("");
    try { setInvoice(await portal<IssuedInvoice>("billingInvoice", {invoice: id})); }
    catch (error) { setMessage(error instanceof Error ? error.message : "The invoice could not be opened."); }
    finally { setOpening(false); }
  }
  function refresh() {
    setInvoice(null);
    setData(null);
    setMessage("");
    setReload(value => value + 1);
  }
  const statement = <section className="subscription-statement" aria-label="Business subscription statement">
    <h3>Subscription statement</h3>
    {message && (data || !ownerWorkspace) && <p role="alert"><Feedback text={message}/></p>}
    {!data && !message && <p role="status">Loading statement…</p>}
    {data && <>
      <p>{data.businessName} · {billingDate(data.asOf)}</p>
      <dl className="invoice-amounts"><div><dt>Subscription balance</dt><dd>{formatLkrMinor(data.balanceMinor)}</dd></div>
        <div><dt>Recorded subscription payments</dt><dd>{formatLkrMinor(data.recordedMinor)}</dd></div></dl>
      <h4>Plan for {billingMonth(data.asOf)}</h4>
      {data.periodPlan ? <p>{data.periodPlan.plan.name} · <span className="invoice-money">{formatLkrMinor(data.periodPlan.plan.monthlyMinor)}</span> per month.</p> : <p><Copy en={"No subscription covers this month."}/></p>}
      <h4>Plan assignments</h4>
      {data.assignments.length === 0 ? <p><Copy en={"No subscription plan has been assigned."}/></p> : <ul>{data.assignments.map(item =>
        <li key={item.id}><strong>{item.plan.name}</strong> · <span className="invoice-money">{formatLkrMinor(item.plan.monthlyMinor)}</span> per month.
          {" "}Effective {billingDate(item.effectiveOn)}<Copy en={". First billed month"}/> {billingMonth(item.firstMonth)}.</li>)}</ul>}
      <h4>Issued invoices</h4>
      {data.invoices.length === 0 ? <p><Copy en={"No subscription invoices have been issued."}/></p> : <ul className="invoice-list">{data.invoices.map(item =>
        <li key={item.id}><span>{billingMonth(item.periodStart)} · {billingStatus(item.status)} · <span className="invoice-money">{formatLkrMinor(item.balanceMinor)}</span> due</span>
          <button type="button" disabled={opening} onClick={() => open(item.id)}>Open invoice {item.number}</button></li>)}</ul>}
    </>}
    <button type="button" disabled={opening} onClick={refresh}>Refresh statement</button>
    {invoice && <InvoiceView invoice={invoice}/>}
  </section>;
  if (!ownerWorkspace) return statement;
  return <>
    {data && <OverdueNotice data={data} manualPastDue={ownerWorkspace.manualPastDue}/>}
    {!data && message && <div className="subscription-notice">
      <p role="alert"><Required en={"Subscription status is unavailable. Try loading the statement again."}/></p>
      <button type="button" onClick={refresh}><Required en={"Retry subscription status"}/></button>
    </div>}
    <details className="business-subscription" onToggle={event => {
      if (event.currentTarget.open) refresh();
    }}>
      <summary><Copy en={"Subscription statement and invoices"}/></summary>
      {statement}
    </details>
  </>;
}
