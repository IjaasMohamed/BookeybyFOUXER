# S-04 WO-03 progress

The Owner approved public source publication on 11 December 2026. [Initial PR #18](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/18) implements verified guest confirmation for payment at the venue, private tickets and management, pending-code recovery, and immutable owner payment records. It was externally merged to main `a16a51e0` before WO-03 acceptance; main CI passed. A separate continuation completes trusted mode enablement and evidence without changing the external [QR desk review PR #20](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/20).

All seven required jobs passed at `7a1145e3`: lint/typecheck, 37 Vitest tests, all 651 PostgreSQL tests, production build, HTTP (10), ticket/QR (2), portal (1), guest hold (2), public Playwright (38), and Lighthouse. The next revision adds a [trusted pay-at-venue opt-in contract](PAY_AT_VENUE.md) with synthetic non-demo coverage and corrected full-content screenshots. Those changes still require their own final-head CI. See the [WO-03 report](../ops/reports/V2-WO-03.report.md).

## Pending integrations

| Integration and interface | Current behavior | Verification still required |
| --- | --- | --- |
| Guest verification delivery (`src/lib/guest/verification.ts`) | MockMailbox only: disposable loopback databases and `.invalid` recipients; rejects Vercel. | Real delivery adapter, configured sender, failure/retry handling and scoped hosted end-to-end verification. Deployed guest verification is not live. |
| Payment provider (`src/lib/payments/provider.ts`) | Deterministic MockPaymentProvider returns `not_processed` and collected zero. Owner offline records require DEMO provenance or a trusted business opt-in; no money moves. Existing refund obligations remain recordable after disablement. | Approved live cancellation terms, scoped mode activation, reconciliation and hosted contract tests. Any later gateway requires configured callbacks and verification. |
| Hosted Auth, Storage and private Broadcast | Tests use local synthetic auth/DB fixtures. | Scoped hosted authorization, real issuance/refresh, storage policies and private channel enforcement. |
| Trusted ingress attribution (`clientIp` in booking security) | Requests without verified ingress headers share one rate bucket. | Trusted proxy/header integration and spoofing/rate-limit tests on the selected deployment. |

Synthetic policy records all collected money as requiring offline refund review after cancellation, including the fee. This does not approve real financial terms. Hosted database changes and a customer launch remain separately gated.

