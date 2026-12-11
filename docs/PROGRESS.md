# Bookey development progress

WO03 was accepted and squash-merged as `3af2f2d5ba7041095c95870e3846c469b1204d5e`; [main run48763892735](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48763892735) passed all seven jobs. Its [inspected ticket/payment evidence](../ops/evidence/S-04/WO03.md) and [report](../ops/reports/V2-WO-03.report.md) remain preserved.

WO04 was accepted and merged as `d460e1cb643ffe2d79140cf3d16a226223cf5549`; [main run48773269003](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48773269003) passed all seven jobs. Its [calendar evidence](../ops/evidence/S-04-calendar/README.md) remains preserved.

WO05A remains in progress on [PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26). Application head `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df` passed all seven jobs in [run48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817): PostgreSQL894, Vitest47, HTTP18, owner4, calendar2, ticket/QR3, portal1, guest2 and public38. Its32 synthetic captures were inspected but their repository publication is blocked pending specific image approval. They are **not committed**. External main `a7943efe0a0fd7d614c932b67ac8bbbb87ea0fe4` is integrated while preserving A's deterministic focus fix; the additional preview-provider boundary tests require the resulting head's CI. See the [WO05A report](../ops/reports/V2-WO-05A.report.md) and [owner operations contract](OWNER_OPERATIONS.md). Slice B configuration remains queued.

## Pending integrations

| Integration and interface | Current behavior | Verification still required |
| --- | --- | --- |
| Guest delivery (`src/lib/guest/verification.ts`) | MockMailbox serves disposable loopback databases and `.invalid` addresses. Optional single-recipient Preview transport is present but disabled/unconfigured; Production and mixed settings fail closed. | New route/issue boundary CI plus approved sender/account/protected-Preview rehearsal, real received-inbox and scoped hosted end-to-end proof. |
| Payment provider (`src/lib/payments/provider.ts`) | Deterministic stub returns `not_processed`, collected zero. Manual records describe offline activity; no money moves. | Approved live cancellation terms, reconciliation and scoped mode activation. A later gateway needs separate provider/callback verification. |
| Pay-at-venue enablement | Operator-only setting, default false, append-only mode audit. Disablement blocks new holds/confirmations/collections; existing obligations remain manageable. | Exact business/project/reviewed SHA, approved terms and rollback/testing scope at the hosted gate. No migration enables a business. |
| Hosted Auth, Storage, private Broadcast | Local synthetic auth/DB fixtures only. | Real issuance/refresh, storage policies and private channel authorization. |
| Calendar Realtime client | Authenticated four-second polling delivered in WO04. | WO10-C subscription/reconnect behavior and cross-tenant delivery proof; polling does not complete Realtime. |
| Booking customer details | WO05A adds private owner-supplied name/contact/players/requests/channel and actual creator; contact is explicitly unverified. | Final A review; add-on/per-player configuration in B; verified guest detail/provenance persistence in WO10-A. |
| Trusted ingress (`clientIp`, booking security) | Unverified headers share one rate bucket. | Trusted proxy/header integration plus spoofing/rate-limit tests on the selected deployment. |

Financial terms remain synthetic: cancellation exposes all recorded money for offline refund review, including the fee. Configuration capability does not establish production readiness.
