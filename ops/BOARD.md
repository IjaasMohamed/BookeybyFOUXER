# Bookey sprint board

The Tech Lead owns this board. Read the open PR before dispatching or reviewing. Times are Sri Lanka time. The launch route and command probes are in [CHANNEL.md](CHANNEL.md).

| Sprint | Status | Scope and exit | Evidence |
| --- | --- | --- | --- |
| S-01 Foundation | ACCEPTED | Scaffold, CI, design system and PostgreSQL/RLS foundation. | Tech Lead accepted [PR #5](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/5) at `4e2ba72`, already merged as `4bb9ffc`. [Reviewed head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47832267298) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47833142066) passed. Verified the production artwork test and inspected all 20 captures. |
| S-02 Booking engine and RLS | ACCEPTED | Booking, lifecycle and RLS implementation verified in CI. | [PR #7](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/7), reviewed head `f374d22`, merged as `e91aa18`. [Head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47844543934) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48007967374) passed. Hosted Auth, private Broadcast and cron remain open in WO-014. |
| S-03 Business and admin | PARTIAL | Account lifecycle, venue setup and calendar merged. Hosted Auth, Storage and private Broadcast require real transport evidence. | [PR #8](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/8) merged as `380a823`. [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48032395237) passed. [PR #10](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/10) merged as `2dc5e14`. Owner confirmed the configured hook. Real provider-level checks remain open. Hosted migration history and unattended expiry verified on 8 Dec. |
| S-04 Customer and business app | WO-02/03/04 ACCEPTED; WO-05A integration review on `sprint/S-04-owner-operations` | [WO-05 slice A](sprints/V2-WO-05.md): timetable booking creation, Closed Today and targeted reopening. Slice B configuration remains queued. | [WO-04 PR #22](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/22) accepted at `eb89dda2c240d3349e521b5c44fc83e7a16eaab7`, squash-merged as `d460e1cb643ffe2d79140cf3d16a226223cf5549`; [head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48772426172) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48773269003) passed. Verified757 PostgreSQL/41 unit tests, HTTP13, calendar2, ticket/QR3, portal1, guest2 and public38. All8 committed captures exactly match inspected passing-run bytes. WO03 remains accepted through PR21. Polling is delivered; Realtime/full hosted validation remain WO10C. |
| S-05 Subscriptions and accounting | QUEUED | Subscriptions, manual invoicing, settlement and suspension. Payment gateway integration deferred. | [Current delivery order](sprints/V2-WO-03.md#delivery-sequence-after-acceptance). |
| S-06 Engagement and PWA | QUEUED | Reminders, reviews/replies/moderation, installability, SEO and Sinhala/Tamil-ready message catalogs. | Check offline behavior, accessibility and consent. |
| S-07 Acceptance and launch | QUEUED | Hardening, mobile performance, pre-release rehearsals, live environment checklist, deployed Owner acceptance. | Explicit go-live decision. |

**Statuses.** QUEUED is an outline. DRAFT is being scoped. READY has a reviewed work order for dispatch. IN_PROGRESS starts at dispatch and includes awaiting Developer acknowledgement. IN_REVIEW requires a report and finished CI. ACCEPTED records an actual merge. BLOCKED names the dependency and who can clear it. A sprint status alone never establishes that implementation or tests ran.

**Monitoring.** Active-turn Tech Lead/Developer coordination resumed 11 Dec. A saved background schedule could not be verified in this session. Review final-head CI and evidence, merge accepted work, verify main, then dispatch the next work order.

## Current delivery queue

**Current checkpoint:** WO05A source `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df` passed all seven checks in [run48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817). Root independently verified the logs and inspected all32 final-source mobile/desktop captures. Their948,279 image bytes are not committed: automatic approval review rejected screenshot publication and the specific Owner approval is pending. No alternate upload route is permitted. [Review checkpoint](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26#issuecomment-7621832149).

External PR23/24 merges moved main to `a7943efe0a0fd7d614c932b67ac8bbbb87ea0fe4`. Its [run48789357506](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48789357506) failed the existing calendar Today-focus check. Preserve those merges, integrate main into PR26 and retain the tested focus fix. The Preview-only email adapter remains unconfigured; route-boundary tests are required before activation. Do not dispatch WO05B until the combined reviewed source and main are healthy. WO05B preparation may continue without a second implementation PR.


[WO-05 owner operations, slice A](sprints/V2-WO-05.md) is READY and dispatched on `sprint/S-04-owner-operations` after accepted WO04 and green main. Continue the existing Developer; no duplicate worker. Slice B configuration follows as a separate PR, then WO06 subscriptions/governance and the remaining [complete product queue](owner/V2_DELIVERY_MAP.md).

External PR20 was merged by the Owner account as `0fc723ab` with no source-tree change before WO04 acceptance. PR23 repeats the already accepted WO03 head and has a coordination comment; do not restart its implementation. Root does not overwrite these external branches.

Follow the [Owner’s revised work sequence](sprints/V2-WO-03.md#delivery-sequence-after-acceptance). Use one hosted verification gate before pilot or publication. Customer publication requires Owner approval.

## Earlier delivery queue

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

