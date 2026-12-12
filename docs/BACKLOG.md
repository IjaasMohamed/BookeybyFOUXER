# Remaining product and integration work

The [Owner v2 directive](../ops/owner/V2_MASTER_DIRECTIVE.md), [delivery map](../ops/owner/V2_DELIVERY_MAP.md) and current board supersede the original sprint bootstrap proposals. Implemented source is not equivalent to hosted acceptance; current execution is in [PROGRESS](PROGRESS.md).

| Remaining contract | Required outcome |
| --- | --- |
| WO06A-1 first booking | A FOUXER administrator configures the fee for a newly registered venue. The fixture journey covers issuance, forced owner password change, published inventory, discovery, held quote, reloaded ticket and same-booking check-in. See the [WO06A-1 report](../ops/reports/V2-WO-06A-1.report.md) and [fee recovery checks](../ops/reports/V2-WO-06A-1-FEE-RETRY.report.md). |
| WO06A-2 | Versioned monthly plans, business assignments, immutable issuance, scoped statements and printable invoices on PR30. [Finance contract](SUBSCRIPTION_BILLING.md) · [Execution status](../ops/reports/V2-WO-06A-2.report.md) |
| WO06A-3 | The [ledger tests](../tests/db/settlement.test.mjs) cover concurrency, upgrade, void and grants. The [portal journeys](../tests/integration/subscription-browser.test.mjs) reconcile the statement and paper, then exercise DEMO suspension and Auth retry. [Execution record](../ops/reports/V2-WO-06A-3.report.md) |
| WO06A closeout | [Owner notice and reconciliation](../ops/reports/V2-WO-06A.report.md) for two tenants and two periods. [Database](../tests/db/accounting-closeout.test.mjs) · [Browser](../tests/integration/accounting-closeout-browser.test.mjs) |
| WO06B | [Business access trace](BUSINESS_ACCESS.md) covers the four business roles. [Platform access](PLATFORM_ACCESS.md) covers Finance, assigned Support and audited read-only view. [Platform controls](PLATFORM_CONTROLS.md) cover listing moderation, the bounded audit export, calendar shortcuts and private announcements. [Optional MFA](../ops/reports/V2-WO-06B-4.report.md) and the [seven-role matrix](../ops/reports/V2-WO-06B.report.md) await independent review. Hosted verification remains open. |
| WO07 / WO08 / WO09 | Customer account/engagement, business operations and platform services assigned by their dispatched scopes. Do not count future placeholders as delivered. |
| WO10-A guest details/discovery | Persist approved guest name/contact and durable verification provenance in the existing private booking-details contract; complete richer discovery and booking details. Phone hashes and ephemeral challenges alone are not proof of a verified customer label. |
| WO10-B remaining booking features | Promotions, recurring/groups/waitlists and other explicitly assigned booking capabilities, without client-authored money or weakened exclusion. |
| WO10-C integration/hardening | Supabase Realtime client subscribe/reconnect/resubscribe and cross-tenant event delivery; image decoding/metadata hardening; security/runtime/dependency verification; protected hosted rehearsal. |
| Hosted release gates | Actual scoped migrations, protected runtime bindings, Auth issuance/refresh, real authorized email receipt, Storage proof, same-booking QR check-in and tenant isolation. Customer release remains a separate gate. |

WO05A's private supplied name/contact/players/requests/channel/creator contract is accepted. WO05B adds explicit duration/party/add-on snapshots; it does not invent missing historical guest details. Messaging/receipt delivery and League identity/credit retain their own scheduled implementations and adapter proof. The calendar currently uses a four-second authenticated poll; this does not complete Realtime delivery.

Pay-at-venue remains current. The online payment gateway is deferred; offline records describe money received/returned outside Bookey. Translation/legal approval, commercial prices and live notification/provider activation cannot be inferred from synthetic fixtures.
