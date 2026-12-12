# FOUXER access in the admin portal

[WO06B-2](../ops/sprints/V2-WO-06B-2.md) · [Operation matrix](../ops/sprints/V2-WO-06B.md) · [Business permissions](BUSINESS_ACCESS.md) · [Captures](../ops/evidence/S-05-platform-access/README.md)

## Provision and revoke

Keep the existing singleton Super Admin bootstrap. In a disposable environment, use the private Auth administrator interface to create a dedicated confirmed email/password user. Verify the person and email privately. The [fixture](../tests/integration/platform-access-browser.test.mjs) uses the server SDK against loopback Mock Auth. No SQL enrollment or public signup is required. Hosted delivery and sign-in remain unverified.

In `/admin`, open **Platform access → Finance and Support staff**. Enter the Auth user ID, matching confirmed email, role and reason. Save and deliver access privately. Staff sign in at `/admin`. To change or revoke access, select the person, choose the new role, supply the reason and save. A stale revision requires a roster refresh. Removing Support clears open assignments. Restoring Support leaves those cases unassigned.

## Verification map

[Service gates](../src/lib/portal/platform.ts) · [Billing](../src/lib/portal/billing.ts) · [Migration 029](../supabase/migrations/20261212002900_platform_access.sql) · [PostgreSQL tests](../tests/db/platform-access.test.mjs) · [Production HTTP and keyboard journey](../tests/integration/platform-access-browser.test.mjs)

| Portal operation | PostgreSQL allowance and denial | HTTP and browser checks |
| --- | --- | --- |
| `platformRoster`, `assignPlatform` | Super Admin only. Confirmed matching identity, no self or business grants. Reject stale versions, unknown users and admin grants. | Save from the portal, replay and change a request. Deny Finance, Support and an owner. |
| `financeBusinesses`, `billingDraft`, `issueBillingInvoice` | Finance directory returns IDs and names. Invoice checks allow Finance and Super Admin. Terms and policy remain admin-only. | Two businesses, keyboard review and issue. Deny Support invoice access and Finance account, credential, fee and role authority. |
| `billingStatement`, `billingInvoice`, print | Finance and Super Admin retain invoice access. Owners retain their own scope. Deny Support. | Read and print as Finance. Reject the old Finance cookie after reassignment. |
| `recordSubscription`, `reverseSubscription`, `voidSubscription` | Existing offline settlement RPC locks the current role. Payment first commits once. A role change first denies the waiting reversal. | Payment, replayed reversal and replayed void retain the actual actor. Deny Support writes. Existing [void and settlement proofs](../ops/reports/V2-WO-06A-3.report.md) cover the shared accounting rules. |
| `dispute`, `caseQueue`, `assignCase` | Admin or authorized business intake. Admin assigns open cases to current Support only. Staff see their queue. | Two businesses open disputes. Admin assigns and reassigns. Deny business and Finance queue access and Support reassignment. |
| `caseDetail`, `closeCase` | Current assignee only for detail. Assignee or admin closes once at the current revision. Deny another assignee, superseded and closed cases. | Show supplied phone, issue, booking state/time, business, venue and latest invoice status. Deny ledger, registration media and broad oversight. Clear reassigned detail and reject stale closure. |
| `login`, `session` in view mode | [Current entry and name](../supabase/migrations/20261212003000_view_scope.sql) only for the signed viewer. No scope after exit or for other principals. | A second session switches North to South. The first tab removes North before South data arrives. When only the calendar fails, the banner and keyboard exit still work. |
| `openView`, `businessView`, `exitView` | Admin locks its own row. One active target per principal. Block ordinary writes, raw business updates and a stale exit. | Reload and independent signed session retain the same restriction. Reject injected targets and changes to bookings, setup, billing and roles. Exit restores the original actor. |

The [portal](../src/components/portal/workspace.tsx) checks platform sessions every four seconds and Support refreshes assignments every three seconds. Requests check current authority independently. A role or case retry at the committed revision reuses the event. A changed command conflicts. Each event records the authenticated actor, target, reason and operation. View exit references the entry operation. The view spans sessions until explicit exit, including after sign-out. It displays the selected business calendar by Colombo date without booking contacts or an impersonation token.

Use `pnpm build && node --test tests/db/platform-access.test.mjs tests/integration/platform-access-browser.test.mjs` with disposable PostgreSQL. Leave the protected pilot at 024.
