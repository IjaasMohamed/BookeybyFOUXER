# WO-06A · Subscription invoices and recorded settlement

Slice 06A-1 is READY following WO05A and WO05B acceptance. The remaining finance slices are queued. This is slice A of [WO06](V2-WO-06.md); role/governance slice B remains required.

## Delivery order

Deliver these in independently reviewed pull requests so a new business can reach its first booking before the monthly billing work is complete. Keep all three slices on the board until their individual head and main checks have passed.

| Slice | Working branch | User-facing result |
| --- | --- | --- |
| [06A-1](V2-WO-06A-1.md) | `sprint/S-05-venue-activation` | FOUXER sets an audited service fee for a newly registered synthetic venue. Its owner configures the venue and a guest books it. |
| [06A-2](V2-WO-06A-2.md) | `sprint/S-05-invoices` | FOUXER versions plans and assignments, drafts and issues monthly invoices. A business can read and print its own invoice. |
| [06A-3](V2-WO-06A-3.md) | `sprint/S-05-settlement` | FOUXER records offline payments/reversals, reconciles balances and evaluates due/grace, reminders and suspension with an audited override. |

06A-1 keeps the existing pay-at-venue activation boundary. Recheck the detailed 06A-2 order against the accepted schema and interfaces from 06A-1 before dispatch. Recheck 06A-3 against accepted 06A-2. The original finance, authorization, concurrency and evidence requirements below apply across the three slices.

## Objective and entry points

FOUXER configures plans, assigns a business and issues a monthly invoice. The business sees its plan, invoices, due dates and recorded balance. FOUXER can record offline settlement, reverse an erroneous record and apply a configured overdue policy through the existing lifecycle adapter. Build on accepted ledger, audit, suspension and credential behavior; no real charge is made by this feature.

## Ordered work

1. **Plans and assignments.** Server-validated ordinary LKR amounts, billing period/due/grace settings and versioned plan assignments. Empty production configuration is explicit. Names and prices are synthetic only in fixtures. Plan edits affect future invoices, never issued lines. A change's effective date and treatment of a partial month must be shown before confirmation; do not silently invent a prorated amount or backdate an assignment.
2. **Invoice draft → issue.** One canonical tenant/calendar billing period in Asia/Colombo; one issuance under concurrent/retried requests. A draft can be reviewed/changed. Issue freezes lines, total, LKR currency, business/customer-facing identity snapshot, issue/due/grace timestamps and invoice number. Show period boundaries explicitly, including December→January and leap February. A later correction is an audited void/reversal or new adjustment, not an UPDATE to issued money. Do not invent tax, VAT, company registration or bank details.
3. **Offline payment record.** Admin records exact amount, occurred-on date, payment method, reference and optional note using a request key. Exact retry returns the prior result; same key/different payload conflicts. Payment/reversal ledger is append-only; reject overpayment rather than silently creating an unimplemented credit balance. A reversal references the original entry and cannot exceed its remaining amount. A paid invoice can become partially/unpaid after a reversal, with audit; no deletion of money history. Clearly label this as a record of an external payment.
4. **Business finance and printing.** Plan, current balance, invoice list/detail and print/download view with actual approved company contacts. Show unpaid/partially paid/paid/overdue/void states consistently. Separate venue booking cash, service-fee receivable, optional commission and subscription billing; do not add them into one misleading earnings number. Reporting derives from the same ledger and reconciles to the printed invoice.
5. **Due/grace evaluation and suspension.** Scheduled idempotent evaluation with a controlled clock in tests. Reminder outbox is deduplicated and visibly pending unless a transport delivered it. Auto-suspension defaults OFF. A configured synthetic ON policy can transition after the disclosed grace boundary; preserve future reservations and existing financial history. Use the existing audited lifecycle entry point and safe provider retry/reconciliation. Manual override/revoke/reinstate require reason; record who made it and whether automatic evaluation may supersede it. Avoid a repeat-job loop that immediately undoes a deliberate reinstatement. Suspension must block old-token business writes and new booking claims and remove public listings.

   The unattended evaluator must have a dedicated, narrowly granted execution path and an explicit job audit identity; do not manufacture an Owner JWT or let a public request provide an administrator UUID. Direct user and cross-tenant calls to the job entry point must fail. Prove duplicate/concurrent evaluations preserve the same invoice/reminder/outcome and that provider failures leave retryable work without reporting a successful Auth ban.
6. **Permissions and operational clarity.** Current authorized FOUXER administrator performs financial mutations; businesses only read their own statements. Prepare functions for WO06B Finance role without granting it prematurely. Existing scheduling/restricted staff cannot see unauthorized finance or mutate it. Expose unconfigured schedules and provider delivery accurately.

## FOUXER service fee setup for a new venue

A venue created through the business portal currently has no application entry point to set its customer service fee. The [quote function](../../supabase/migrations/20261211002100_configuration.sql) requires the corresponding `bookey_private.venue_fees` row. The disposable seed supplies it for pre-existing demo venues. The registration form's commission field and a subscription assignment do different jobs. This is part of the Owner's section 7 business lifecycle requirement.

- Provide an audited FOUXER Admin control that selects the actual business and venue, shows whether the fee has been configured and accepts an ordinary nonnegative LKR amount. Preserve the distinction between an explicit zero fee and an unconfigured fee. Reuse the existing server quote and price snapshot. Verify the actor again at the database boundary, serialize changes against new bookings and support identical retries without duplicate changes. No price is authorized for a real venue by an example in this order.
- Make the next setup action visible to the appropriate administrator when a new venue lacks a fee. Venue staff and customers cannot set the fee. Keep the non-DEMO pay-at-venue activation and its separate authorization/audit intact. Changing a fee must never enable a payment mode, collect money or change existing holds, confirmed bookings or offline ledger entries.
- Exercise registration → first owner login → new venue/resource/hours/rate → admin sets first service fee → guest quote/hold/ticket. Build these rows through the real application entry points without using the seed to supply the new venue's fee. Show the same separately itemized amount on quote and ticket. Cover unconfigured, zero and positive values, editing after a hold, ordinary-LKR validation, cross-venue and unauthorized requests, and a retry/concurrent claim. Keep subscription invoices, optional commission and the one-time customer fee separately identifiable.

## Fixed ledger examples (synthetic only)

| Operation | Invoice total | Net recorded payment | Balance |
| --- | --- | --- | --- |
| Issue invoice | LKR 3,500.00 | LKR 0.00 | LKR 3,500.00 |
| Record first payment | LKR 3,500.00 | LKR 1,000.00 | LKR 2,500.00 |
| Record remainder | LKR 3,500.00 | LKR 3,500.00 | LKR 0.00 |
| Reverse LKR 500 of the remainder | LKR 3,500.00 | LKR 3,000.00 | LKR 500.00 |

An exact retry at any line leaves totals unchanged. An extra LKR 0.01 when the balance is zero is rejected. Voiding a settled invoice cannot orphan positive payment records; require a defined complete reversal before void, or implement an equally explicit reconciled credit/refund model with tests.

## Acceptance and evidence

- PostgreSQL RLS for every new table; explicit grants, scoped definers and full affected role/operation matrix. Two tenants, own/foreign business users, scheduling/restricted staff and FOUXER admin. Include direct INSERT/UPDATE/DELETE and self-promotion attempts.
- Concurrent invoice generation, duplicate/different-payload settlement, payment versus reversal, due evaluation versus manual override, and tenant suspension versus booking. Follow the accepted configuration/venue/resource/row lock order where relevant.
- Boundary tests for ordinary decimal input, negative/overflow money, month/year/leap periods, issue/due/grace equality, draft edits, immutable issued lines, partial/complete/reversed payment, void rules and job retries.
- HTTP/browser admin plan → assignment → draft → issued invoice → partial/full record → reversal; business statement/print reconciles. Overdue → suspend → old-session denial → reinstatement. Provider failure remains explicit and retryable.
- 360px/desktop, both themes, keyboard/focus, axe, reduced motion and no console errors. Capture the new screens for actual review in CI. Until repository image publication is approved, retain a text-only provenance index in `ops/evidence/S-05-subscriptions/`, with source/run, hashes, dimensions and byte counts; combined capture-plus-index size <=2,000,000 bytes. Actual image inspection is required, finite artifact retention is disclosed, and the index is not image storage. Do not retry the previously blocked image payloads or weaken existing evidence checks.
- Full final-head Bookey CI and report `ops/reports/V2-WO-06A.report.md`, architecture/progress/requirement trace. Real external settlement, hosted schedules and Auth bans are NOT RUN until actually exercised under the hosted plan.

## Out of scope and done

No card/bank/gateway charge, paid provider, fabricated live plan, tax/legal terms or receipt that claims Bookey moved money. WO06B still completes Manager/Finance/Support, 2FA and governance. Slice A requires executed evidence of the actual admin and business paths, not only a billing schema.
