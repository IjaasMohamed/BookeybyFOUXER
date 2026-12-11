# Bookey development progress

WO03 was accepted and squash-merged as `3af2f2d5ba7041095c95870e3846c469b1204d5e`; [main run48763892735](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48763892735) passed all seven jobs. Its [inspected ticket/payment evidence](../ops/evidence/S-04/WO03.md) and [report](../ops/reports/V2-WO-03.report.md) remain preserved.

WO04 is in progress on [PR22](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/22). Month/day summaries, resource timetable, private booking drawer and explicit completion are implemented. CI iteration is ongoing: run48768066139 passed lint/typecheck, unit and build, but DB/HTTP fixture setup failed and prevented browser execution. The current corrections await execution; no screenshot or final acceptance claim is made. See the [current report](../ops/reports/V2-WO-04.report.md) and [calendar calculation/authorization contract](CALENDAR.md).

## Pending integrations

| Integration and interface | Current behavior | Verification still required |
| --- | --- | --- |
| Guest delivery (`src/lib/guest/verification.ts`) | MockMailbox serves disposable loopback databases and `.invalid` addresses; rejects Vercel. | Real adapter, sender configuration, failure/retry behavior and scoped hosted end-to-end proof. |
| Payment provider (`src/lib/payments/provider.ts`) | Deterministic stub returns `not_processed`, collected zero. Manual records describe offline activity; no money moves. | Approved live cancellation terms, reconciliation and scoped mode activation. A later gateway needs separate provider/callback verification. |
| Pay-at-venue enablement | Operator-only setting, default false, append-only mode audit. Disablement blocks new holds/confirmations/collections; existing obligations remain manageable. | Exact business/project/reviewed SHA, approved terms and rollback/testing scope at the hosted gate. No migration enables a business. |
| Hosted Auth, Storage, private Broadcast | Local synthetic auth/DB fixtures only. | Real issuance/refresh, storage policies and private channel authorization. |
| Trusted ingress (`clientIp`, booking security) | Unverified headers share one rate bucket. | Trusted proxy/header integration plus spoofing/rate-limit tests on the selected deployment. |

Financial terms remain synthetic: cancellation exposes all recorded money for offline refund review, including the fee. Configuration capability does not establish production readiness.
