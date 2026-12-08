# Bookey sprint board

The Tech Lead owns this board. Read the open PR before dispatching or reviewing. Times are Sri Lanka time. The launch route and command probes are in [CHANNEL.md](CHANNEL.md).

| Sprint | Status | Scope and exit | Evidence |
| --- | --- | --- | --- |
| S-01 Foundation | ACCEPTED | Scaffold, CI, design system and PostgreSQL/RLS foundation. | Tech Lead accepted [PR #5](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/5) at `4e2ba72`, already merged as `4bb9ffc`. [Reviewed head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47832267298) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47833142066) passed. Verified the production artwork test and inspected all 20 captures. |
| S-02 Booking engine and RLS | ACCEPTED | Booking, lifecycle and RLS implementation verified in CI. | [PR #7](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/7), reviewed head `f374d22`, merged as `e91aa18`. [Head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47844543934) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48007967374) passed. Hosted Auth, private Broadcast and cron remain open in WO-014. |
| S-03 Business and admin | PARTIAL | Account lifecycle, venue setup and calendar merged. Hosted Auth, Storage and private Broadcast require real transport evidence. | [PR #8](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/8) merged as `380a823`. [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48032395237) passed. [PR #10](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/10) merged as `2dc5e14`. Owner confirmed the configured hook. Real provider-level checks remain open. Hosted migration history and unattended expiry verified on 8 Dec. |
| S-04 Customer app | IN PROGRESS · `sprint/S-04-guest-hold` · [V2 WO-02](sprints/V2-WO-02.md) | Discovery with list/map, venue, available slots, hold, Mock checkout, ticket, history, cancellations, rebooking and favourites. | [Draft customer sprint](sprints/S-04.md). WO-01 accepted in #11. Current hosted gate and next slices are recorded in [progress](../docs/PROGRESS.md). |
| S-05 Payments and accounting | QUEUED | PayHere sandbox, configurable fee/deposit/full modes, reconciled ledger, monthly invoices, disputes and refunds. | Live money requires explicit approval. |
| S-06 Engagement and PWA | QUEUED | Reminders, reviews/replies/moderation, installability, SEO and Sinhala/Tamil-ready message catalogs. | Check offline behavior, accessibility and consent. |
| S-07 Acceptance and launch | QUEUED | Hardening, mobile performance, pre-release rehearsals, live environment checklist, deployed Owner acceptance. | Explicit go-live decision. |

**Statuses.** QUEUED is an outline. DRAFT is being scoped. READY has a reviewed work order for dispatch. IN_PROGRESS starts at dispatch and includes awaiting Developer acknowledgement. IN_REVIEW requires a report and finished CI. ACCEPTED records an actual merge. BLOCKED names the dependency and who can clear it. A sprint status alone never establishes that implementation or tests ran.

**Monitoring.** A 15-minute thread task was requested. The scheduler returned an error and activation is unverified. Step 10 of the [one-time setup pack](owner/OWNER_SETUP_PACK.md) has the exact in-chat setup.

## Delivery queue

1. Review S-03 implementation commits and evidence on PR #8. The read-only Bookey project check found zero application tables and zero migration records. Auth and Realtime functions exist and pg_cron is available. Hosted functional verification belongs to WO-014.
2. GitHub requires `Bookey CI` on `main`, including administrators. Force pushes are disabled. The Tech Lead read back both settings after saving the rule.
3. Use the existing Bookey Supabase project for hosted testing with synthetic data. CI uses disposable PostgreSQL. The S-04 review and S-07 release decision use the Owner's single-project workflow. Customer-facing publication requires explicit Owner approval.

## Risks

| Risk | Handling | Owner |
| --- | --- | --- |
| A sprint branch exists but no cloud worker has started | Check PR comments, reactions, task links and branch changes. Use one fallback prompt on the same PR if channel A fails. | Tech Lead |
| Shared inventory is oversold or leaked between businesses | Database constraints, transactional RPCs, concurrent independent clients and a real RLS role matrix. | Developer, verified by Tech Lead |
| CI or a preview relies on live secrets | Run PR CI with local PostgreSQL and Mock. Use the existing Bookey project for hosted tests. Keep privileged credentials in the relevant server-side environment. | Tech Lead |
| Provider approval, domain or hosting plan delays launch | Use Mock and CI now. Test a stable sandbox callback before live sign-off. Obtain the Owner's explicit spend and release approval. | Owner at the named gate |

## Decision log

| Date | Decision | Basis |
| --- | --- | --- |
| 7 Dec 2026 | Use the existing published environment for S-01 via a single Owner handoff. | Channel A declined the PR request. Channel B is unavailable locally. Channel C explicitly names the branch so the cloud can resume the existing PR. |
| 7 Dec 2026 | Use the connected GitHub account for Tech Lead repo operations. | Read and initial commit verified. The local CLI is unavailable. |
| 7 Dec 2026 | Develop against Mock and disposable PostgreSQL first. | Developer has no requirement for hosted secrets. |
| 7 Dec 2026 | Owner defaults are proposals until their individual approval rules apply. | See [Owner decisions](owner/OWNER_DECISIONS.md) and [operational decisions](DECISIONS.md). |
