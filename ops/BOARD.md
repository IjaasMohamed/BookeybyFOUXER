# Bookey sprint board

The Tech Lead owns this board. Read the open PR before dispatching or reviewing. Times are Sri Lanka time. The launch route and command probes are in [CHANNEL.md](CHANNEL.md).

| Sprint | Status | Scope and exit | Evidence |
| --- | --- | --- | --- |
| S-01 Foundation | READY | Five work orders cover the app scaffold, cloud setup, CI, design system, PostgreSQL/RLS harness and product docs. Exit on green required checks and mobile/desktop evidence. | Dispatch is the next action. |
| S-02 Booking engine and RLS | DRAFT | Transactional holds, expiry, confirmation and atomic moves, overlapping and adjacent-range tests, cross-tenant RLS matrix. | Needs S-01 harness. |
| S-03 Business and admin | QUEUED | Venue onboarding and approval, schedules and pricing, calendars, walk-ins, closures, staff, QR check-in, disputes and admin audit. | Needs booking RPCs. |
| S-04 Customer app | QUEUED | Discovery with list/map, venue, available slots, hold, Mock checkout, ticket, history, cancellations, rebooking and favourites. | Five-minute Owner screen review at the end. |
| S-05 Payments and accounting | QUEUED | PayHere sandbox, configurable fee/deposit/full modes, reconciled ledger, monthly invoices, disputes and refunds. | Live money requires explicit approval. |
| S-06 Engagement and PWA | QUEUED | Reminders, reviews/replies/moderation, installability, SEO and Sinhala/Tamil-ready message catalogs. | Check offline behavior, accessibility and consent. |
| S-07 Acceptance and launch | QUEUED | Hardening, mobile performance, staging rehearsals, live environment checklist, deployed Owner acceptance. | Explicit go-live decision. |

**Statuses.** QUEUED is an outline. DRAFT is being scoped. READY has a reviewed work order for dispatch. IN_PROGRESS starts at dispatch and includes awaiting Developer acknowledgement. IN_REVIEW requires a report and finished CI. ACCEPTED records an actual merge. BLOCKED names the dependency and who can clear it. A sprint status alone never establishes that implementation or tests ran.

## Delivery queue

1. Publish the S-01 work order on its sprint branch, open its draft PR and dispatch once. Verify Developer uptake separately.
2. While S-01 runs, refine S-02's constraint, race, expiry and RLS work from the actual foundation. Check CI and report at the reviewed head.
3. After the S-01 merge and green main CI, require the observed CI check, verify protection, then release S-02. Continue in dependency order.
4. At S-04 collect per-screen yes/no feedback on the actual staging preview. At S-07 present the tested deployed URL and the final checklist. Keep Owner-only release gates open until expressly approved.

## Risks

| Risk | Handling | Owner |
| --- | --- | --- |
| A sprint branch exists but no cloud worker has started | Check PR comments, reactions, task links and branch changes. Use one fallback prompt on the same PR if channel A fails. | Tech Lead |
| Shared inventory is oversold or leaked between businesses | Database constraints, transactional RPCs, concurrent independent clients and a real RLS role matrix. | Developer, verified by Tech Lead |
| CI or a preview relies on live secrets | Run PR CI with local PostgreSQL and Mock. Put sandbox-only hosted credentials in restricted staging settings. | Tech Lead |
| Provider approval, domain or hosting plan delays launch | Use Mock and CI now. Test a stable sandbox callback before live sign-off. Obtain the Owner's explicit spend and release approval. | Owner at the named gate |

## Decision log

| Date | Decision | Basis |
| --- | --- | --- |
| 7 Dec 2026 | Use the connected GitHub account for Tech Lead repo operations. | Read and initial commit verified. The local CLI is unavailable. |
| 7 Dec 2026 | Develop against Mock and disposable PostgreSQL first. | Developer has no requirement for hosted secrets. |
| 7 Dec 2026 | Owner defaults are proposals until their individual approval rules apply. | See [Owner decisions](owner/OWNER_DECISIONS.md) and [operational decisions](DECISIONS.md). |
