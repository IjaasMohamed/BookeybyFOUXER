# Monthly subscriptions and invoices

FOUXER Admin opens **Subscriptions and invoices** in the administration portal. An administrator creates a named monthly LKR plan with an effective month, a price, days from issue to the due date and grace days after that date. A further edit appends a version. A new installation has no price or plan. Commercial terms require a separate business decision.

The editor selects the plan version returned by a successful save. **Refresh plans** rereads the catalogue and preserves the selected plan if that read fails. To create another plan, choose **Create a plan** in **Plan to edit**.

## Assignment and partial months

The administrator selects a registered business, an effective date and the treatment for its first month. A full-month assignment charges its displayed monthly price. Choosing the following month makes the new plan's charge zero in the starting month. The review shows any amount still due under an earlier plan or an already issued invoice. An earlier effective assignment cannot displace a later effective assignment for the same first billing month. The administrator must review changed terms again before confirming. The assignment belongs to the business and can cover multiple venues.

## Issue and dates

The administrator selects a Colombo calendar month and reviews the subscription line, customer, due and grace dates and total. Each period runs from local midnight on the first to local midnight on the first of the following month. December 2030 runs from 30 November 18:30 UTC to 31 December 18:30 UTC. Leap February 2028 ends on 29 February at 18:30 UTC. The human-facing document shows the inclusive dates in Colombo.

The due date is the issue date plus the plan's due days. A positive balance becomes overdue on the Colombo day after the due date. A positive grace period extends through the displayed grace date. A zero invoice has no balance due. An invoice issued before migration 026 starts with its original total outstanding. Booking receipts and fee snapshots stay in the separate booking ledger.

## Identity, concurrency and access

Only the verified platform administrator can create versions, assign a plan or issue an invoice. The issue freezes the registered business/customer identity, effective terms, itemized charges, currency, dates, amount and published issuer identity. The portal supplies the approved name, phone, email and website from the existing company configuration. PostgreSQL matches those four fields to a versioned digest. A future approved identity change needs a new authorized digest in a forward migration. Previously issued documents retain their original fields. No tax, bank account or registration number is inferred.

The database takes the billing terms gate, retains the administrator's registry row, serializes the request key and locks the business for issue. Term changes take the exclusive gate. Issue takes the shared gate. Concurrent issue requests for one business and month resolve to one numbered invoice. A changed reviewed draft returns a conflict. A request key used with another actor or payload also conflicts. Issued rows, assignments, plan versions and operation receipts are append-only. Direct table access is denied to application roles. [Migration 025](../supabase/migrations/20261211002500_subscription_invoices.sql)

## Statements and printing

An owner sees **Subscription past due** in **My venues** during grace, even with the statement closed. It lists the affected months and due dates and links to FOUXER support. Upcoming balances stay in the statement. After a payment or valid void, reopen the statement or use **Refresh statement**. The notice clears when no overdue amount remains. A manual account flag retains its support message alongside any overdue amount. If a read fails, **Retry subscription status** reloads the balance even when the statement is closed.

A business owner opens **Subscription statement and invoices** in the selected business workspace. The statement shows this month's effective plan, assignments, issued invoices and their balances. Opening a number retrieves the immutable itemized issue. **Open printable invoice** opens an authenticated, private, uncached document. **Print invoice** opens the browser's print dialog. The paper includes the frozen issuer and customer, billing period, dates, itemized prices, recorded payments and outstanding amount. Each read verifies the current owner or administrator. Venue scheduling access does not grant statement or print access. [Portal route](../src/app/api/portal/route.ts) · [Print route](../src/app/business/invoices/%5Binvoice%5D/print/route.ts)

## Record an external payment

Select the business and invoice month, then choose **Review invoice draft** to open the issued invoice. Enter the external payment amount in LKR, occurrence date, method and reference. The optional internal note stays private. The owner sees dates, methods, references and corrections on the numbered invoice and in its private printout.

An amount must be positive, within the outstanding balance, and exact to two decimal places or fewer. Choose **Reversal** and the original payment to correct it. The method carries over and the remaining reversible amount limits the correction. The issued lines and number survive every entry. Voiding requires zero net payments, a reason and explicit confirmation. A void invoice has zero balance and accepts no further entries.

## Synthetic due and grace policy

Both scheduling and automatic suspension start off. Only DEMO businesses can opt in. The job uses the current Colombo date. A balance becomes overdue on the day after the due date, including a partially paid balance. The grace date is inclusive. The first later evaluation can suspend an active or past-due business with an unpaid balance and explicit permission. One pending reminder can exist per invoice for each of due, grace and expired. Delivery requires a separate transport and recorded delivery time. No transport runs here.

Saving a policy displays the committed mode immediately. If the next read fails, use **Refresh policy** to reconcile without a second write or audit entry.

The isolated entry point is `node scripts/evaluate-subscriptions.mjs`. It requires `BOOKEY_BILLING_SCHEDULE=enabled` and `BOOKEY_BILLING_JOB_URL` for a separate login granted only `bookey_billing_job`. The synthetic journeys supply loopback Auth bindings. The job reads eligible businesses itself. Its audit principal is `bookey_billing_job` and the actor records the authorizing administrator. The browser cannot supply the job identity or date.

The suspension transaction blocks existing sessions before provider synchronization. An unsuccessful provider call leaves a failed queue row for a subsequent run or **Retry Auth sync** in Operations. To override, revoke or reinstate, choose a business and status in Operations, enter a reason and select **Update status**. Manual decisions disarm automatic suspension. Restoring access requires explicit review even after payment.
