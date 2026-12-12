import "server-only";
import {createHash} from "node:crypto";
import {billingDate, billingStatus, invoiceAmounts, invoicePeriod, settlementLabel, type IssuedInvoice} from "@/lib/billing-view";
import {formatLkrMinor} from "@/lib/pricing";

const printAction = 'document.querySelector("[data-print]").addEventListener("click",function(){window.print()});';
const hash = createHash("sha256").update(printAction).digest("base64");
export const invoicePrintHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-" + hash + "'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

const escape = (value: string | number) => String(value).replace(/[&<>"']/g, character =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"} as Record<string,string>)[character]);
const line = (label: string, value: string) => "<div><dt>" + escape(label) + "</dt><dd>" + escape(value) + "</dd></div>";
const styles = [
  ":root{color-scheme:dark;--paper:#143253;--back:#0b2545;--ink:#fbf6ec;--line:#7790a7}",
  ":root:has(#light-theme:checked){color-scheme:light;--paper:white;--back:#f4f0e8;--ink:#0b2545;--line:#b9ae9b}",
  "*{box-sizing:border-box}body{margin:0;padding:clamp(.75rem,4vw,3rem);background:var(--back);color:var(--ink);font:1rem/1.5 system-ui,sans-serif}",
  "nav,main{max-width:48rem;margin:auto}nav{display:flex;align-items:center;flex-wrap:wrap;gap:.75rem;margin-bottom:1rem}",
  "button,a,label{font:inherit;color:inherit;min-height:44px;display:inline-flex;align-items:center;gap:.4rem}button{border:1px solid var(--line);border-radius:.4rem;padding:.45rem 1rem;background:var(--paper);cursor:pointer}",
  "main{padding:clamp(1rem,4vw,2.5rem);border:1px solid var(--line);border-radius:.65rem;background:var(--paper);overflow-wrap:anywhere}",
  "h1,h2,p,dl{margin:0 0 .7rem}h1{font-size:clamp(1.55rem,4vw,2.2rem)}h2{font-size:1.05rem}header,section{margin-bottom:1.4rem}",
  ".parties{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:1rem}address{font-style:normal}",
  "dl>div{display:flex;justify-content:space-between;align-items:baseline;gap:.75rem;padding:.3rem 0}dd{margin:0;text-align:right}",
  "table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}caption{text-align:left;font-weight:700}th,td{text-align:left;padding:.5rem .15rem;border-bottom:1px solid var(--line)}td:last-child,th:last-child{text-align:right}",
  "li{break-inside:avoid;margin-bottom:.5rem}li strong{display:block;white-space:nowrap}",
  ".amounts dd,th:not(:first-child),tbody td:not(:first-child){white-space:nowrap}",
  ".amounts{margin:1rem 0 0}.amounts div:last-child{font-weight:750;border-top:2px solid var(--line)}:focus-visible{outline:3px solid currentColor;outline-offset:3px}",
  "@media screen and (max-width:600px){dl>div{display:block}dd{text-align:left}table{font-size:.875rem}th,td{padding-inline:0}th+th,td+td{padding-left:.4rem}}",
  "@page{size:A4;margin:16mm}@media print{:root,:root:has(#light-theme:checked){color-scheme:light;--paper:white;--back:white;--ink:#111;--line:#777}body{padding:0;font:11pt/1.4 sans-serif}nav{display:none}main{max-width:none;border:0;padding:0}header,section,table,.amounts{break-inside:avoid}}"
].join("\n");

export function invoicePrintHtml(invoice: IssuedInvoice) {
  const {issuer, customer} = invoice;
  const rows = invoice.lines.map(item => "<tr><td>" + escape(item.description) + "</td><td>" + escape(item.quantity) +
    "</td><td>" + escape(formatLkrMinor(item.unitMinor)) + "</td><td>" + escape(formatLkrMinor(item.amountMinor)) + "</td></tr>").join("");
  const history = invoice.history.map(entry=>{
    const original = invoice.history.find(payment=>payment.id===entry.original);
    const label = settlementLabel(entry)+(original?" · reverses "+original.reference:"");
    const value = entry.kind==="void"?"":"<strong>"+escape(formatLkrMinor(entry.amountMinor))+"</strong>";
    return "<li>"+escape(label)+value+"</li>";
  }).join("");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    "<title>", escape(invoice.number), " · Bookey subscription invoice</title><style>", styles, "</style></head><body>",
    '<nav aria-label="Invoice actions"><button type="button" data-print>Print invoice</button>',
    '<label><input id="light-theme" type="checkbox" aria-label="Light theme"> Light theme</label></nav>',
    '<main><header><p>Subscription invoice</p><h1>', escape(invoice.number), "</h1><p>", escape(billingStatus(invoice.status)), "</p></header>",
    '<section class="parties" aria-label="Invoice parties"><div><h2>Issued by</h2><address><strong>', escape(issuer.name), '</strong><br><span data-contact>',
    escape(issuer.phone), "<br>", escape(issuer.email), "<br>", escape(issuer.website), "</span>", "</address></div>",
    "<div><h2>Billed to</h2><address><strong>", escape(customer.name), '</strong><br><span data-contact>', escape(customer.contact), "<br>",
    escape(customer.email), "<br>", escape(customer.city), ", ", escape(customer.district), "</span>", "</address></div></section>",
    '<section aria-label="Billing dates"><dl>', line("Billing period · Colombo", invoicePeriod(invoice.periodStart, invoice.periodEnd)),
    line("Issued", billingDate(invoice.issueOn)), line("Due date", billingDate(invoice.dueOn)), line("Grace through", billingDate(invoice.graceThrough)),
    '</dl></section><table><caption>Subscription charges</caption><thead><tr><th scope="col">Description</th><th scope="col">Qty</th>',
    '<th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead><tbody>', rows, '</tbody></table><dl class="amounts">',
    invoiceAmounts(invoice).map(([label, value]) => line(label, value)).join(""), "</dl>",
    history ? "<h2>Payment history</h2><ol>"+history+"</ol>" : "", "</main><script>", printAction, "</script></body></html>"
  ].join("");
}
