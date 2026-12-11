# Bookey development progress

Current priority: [PR25](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/25) repairs explicit guest time choice on `review/bookey-explicit-start-choice`. The previous head failed JSX parsing; its browser/Lighthouse checks were skipped. The focused patch preserves current-main closure/date/polling behavior, removes automatic first-slot selection and adds fixture coverage for stale selections, rejected-code reissue and same-intent unknown-write recovery. Its own lint/typecheck/build/full CI and exact-source Vercel preview are **NOT RUN at this edit**; see the [repair report](../ops/reports/PR25-REPAIR.report.md).

WO03 was accepted and squash-merged as `3af2f2d5ba7041095c95870e3846c469b1204d5e`; [main run48763892735](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48763892735) passed all seven jobs. Its [inspected ticket/payment evidence](../ops/evidence/S-04/WO03.md) and [report](../ops/reports/V2-WO-03.report.md) remain preserved.

WO04 was accepted and merged as `d460e1cb643ffe2d79140cf3d16a226223cf5549`; [main run48773269003](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48773269003) passed all seven jobs. Its [calendar evidence](../ops/evidence/S-04-calendar/README.md) remains preserved.

WO05A code was externally merged through [PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26) into `d9558bb507a7b6b905019adf9b4744c1368c7fa6`; [main run48793575352](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793575352) passed all seven jobs. This external merge does not complete the remaining review/evidence closeout. The separate `ff3f40c46d8c53ea4e5591fbc139e1161c346d10` tests/docs/ops checkpoint and32 inspected synthetic captures remain preserved for after PR25. No screenshot payload is published by this repair. Slice B configuration remains queued.

## Pending integrations

| Integration and interface | Current behavior | Verification still required |
| --- | --- | --- |
| Guest delivery (`src/lib/guest/verification.ts`) | MockMailbox serves disposable loopback databases and `.invalid` addresses. An optional single-recipient Preview adapter is present but disabled/unconfigured; Production/mixed/incomplete settings fail closed. | Reviewed boundary-test closeout plus approved real delivery/received-inbox, sender/revocation and scoped hosted proof. |
| Payment provider (`src/lib/payments/provider.ts`) | Deterministic stub returns `not_processed`, collected zero. Manual records describe offline activity; no money moves. | Approved live cancellation terms, reconciliation and scoped mode activation. A later gateway needs separate provider/callback verification. |
| Pay-at-venue enablement | Operator-only setting, default false, append-only mode audit. Disablement blocks new holds/confirmations/collections; existing obligations remain manageable. | Exact business/project/reviewed SHA, approved terms and rollback/testing scope at the hosted gate. No migration enables a business. |
| Hosted Auth, Storage, private Broadcast | Local synthetic auth/DB fixtures only. | Real issuance/refresh, storage policies and private channel authorization. |
| Calendar Realtime client | Authenticated four-second polling delivered in WO04. | WO10-C subscription/reconnect behavior and cross-tenant delivery proof; polling does not complete Realtime. |
| Booking customer details | WO05A adds private owner-supplied name/contact/players/requests/channel and actual creator; contact is explicitly unverified. | Final A review; add-on/per-player configuration in B; verified guest detail/provenance persistence in WO10-A. |
| Trusted ingress (`clientIp`, booking security) | Unverified headers share one rate bucket. | Trusted proxy/header integration plus spoofing/rate-limit tests on the selected deployment. |

Financial terms remain synthetic: cancellation exposes all recorded money for offline refund review, including the fee. Configuration capability does not establish production readiness.
