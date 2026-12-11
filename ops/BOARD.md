# Bookey sprint board

The Tech Lead owns this board. Read the open PR before dispatching or reviewing. Times are Sri Lanka time. The launch route and command probes are in [CHANNEL.md](CHANNEL.md).

| Sprint | Status | Scope and exit | Evidence |
| --- | --- | --- | --- |
| S-01 Foundation | ACCEPTED | Scaffold, CI, design system and PostgreSQL/RLS foundation. | Tech Lead accepted [PR #5](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/5) at `4e2ba72`, already merged as `4bb9ffc`. [Reviewed head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47832267298) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47833142066) passed. Verified the production artwork test and inspected all 20 captures. |
| S-02 Booking engine and RLS | ACCEPTED | Booking, lifecycle and RLS implementation verified in CI. | [PR #7](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/7), reviewed head `f374d22`, merged as `e91aa18`. [Head CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/47844543934) and [main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48007967374) passed. Hosted Auth, private Broadcast and cron remain open in WO-014. |
| S-03 Business and admin | PARTIAL | Account lifecycle, venue setup and calendar merged. Hosted Auth, Storage and private Broadcast require real transport evidence. | [PR #8](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/8) merged as `380a823`. [Main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48032395237) passed. [PR #10](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/10) merged as `2dc5e14`. Owner confirmed the configured hook. Real provider-level checks remain open. Hosted migration history and unattended expiry verified on 8 Dec. |
| S-04 Customer and business app | WO02–05B ACCEPTED | Customer ticket/recovery, business calendar, walk-ins, closures and venue configuration. | [PR #25](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/25), [PR #27](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/27), [PR #28](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28). See the reviewed head and main runs below. |
| S-05 Subscriptions and accounting | 06A-1 MERGED · 06A-2 IN_PROGRESS on `sprint/S-05-invoices` | Monthly plan and business assignment → issued invoice → owner statement and print. Settlement/grace and governance follow. | [PR #29 reconciliation](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7636706208) · [06A-2 scope](sprints/V2-WO-06A-2.md) · [PR #30 handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30#issuecomment-7636647984) |
| S-06 Engagement and PWA | QUEUED | Reminders, reviews/replies/moderation, installability, SEO and Sinhala/Tamil-ready message catalogs. | Check offline behavior, accessibility and consent. |
| S-07 Acceptance and launch | QUEUED | Hardening, mobile performance, pre-release rehearsals, live environment checklist, deployed Owner acceptance. | Explicit go-live decision. |

**Statuses.** QUEUED is an outline. DRAFT is being scoped. READY has a reviewed work order for dispatch. IN_PROGRESS starts at dispatch and includes awaiting Developer acknowledgement. IN_REVIEW requires a report and finished CI. ACCEPTED records an actual merge. BLOCKED names the dependency and who can clear it. A sprint status alone never establishes that implementation or tests ran.

**Monitoring.** Active-turn Tech Lead/Developer coordination resumed 11 Dec. A saved background schedule could not be verified in this session. Review final-head CI and evidence, merge accepted work, verify main, then dispatch the next work order.

## Current delivery queue

**PR25 repair accepted:** exact head `1233beddd1c6ddd4723c39dc3b10471e81e09d61` passed all required checks in [run48801005914](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48801005914), and its separately inspected Vercel preview is READY. Root squash-merged it as `64ad53dfe78b3c9ad6786bf0a1c158d200e2bfae`. It requires a deliberate available time, preserves recovery and neutral email instructions, and proves same-booking QR check-in after reload at both widths. [Main run48804321251](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48804321251) passed all seven jobs. The merged tree exactly matches reviewed tree4601b3b. The next closeout is now READY and dispatched to the same Developer.

**Current source history:** WO05A source `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df` passed all seven checks in [run48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817). Root independently verified the logs and inspected all32 mobile/desktop captures. PR26 was subsequently merged externally into main `d9558bb507a7b6b905019adf9b4744c1368c7fa6`; [main run48793575352](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793575352) passed all seven checks. Earlier PR23/24 changes remain preserved.

**WO05A accepted:** [PR27](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/27), reviewed at `dc820cfadeb9dbb3d2dc84fd5b35ded248863eef`, merged as `76d3c8e3d26c36cd31da140ffcc0b8a457a34b79`. [Exact-head run48806494736](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48806494736) passed all seven jobs: unit59, PostgreSQL894, HTTP30, owner4/calendar2/ticket4/portal1/guest2/public38, Lighthouse100/100. The separately inspected exact-source Vercel preview is READY. [Main run48808499620](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48808499620) passed all seven jobs, with the merged tree matching the reviewed candidate.

**WO05B accepted.** [PR #28](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28) was accepted at `a7d7c4311c170e47b63b42a2957974219334b142` and merged as `a4a2d2f24f60010030eefd18839ded958263c23b`. [Reviewed CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48866596463) and [merged-main CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48869165880) each passed all seven jobs. [Vercel preview](https://bookey-khxkwzu3r-ijaas-projects.vercel.app) built the reviewed source. Fixture coverage included 75 unit tests, 977 PostgreSQL checks, 39 HTTP cases, the configuration and booking browser journeys, and Lighthouse. The 60 original screenshots were visually reviewed and their [text index](evidence/S-04-configuration/README.md) verified.

**Venue activation.** [PR #29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29) merged as `5c3fae28bef1dd4e52a5fb22355e16a26ac7441b`. The file comparison with reviewed `3f51b30` is empty. The [reviewed run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48877991949) and [merged-main run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48880375004) passed all seven jobs. The fictional registration, first pay-at-venue booking and same-booking QR check-in after reload have browser evidence. The merged report still reads `STATE: PARTIAL` and its final text index is outstanding. The admin fee-save after a lost committed response remains an open UI case. [Closeout record](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7636706208)

**Current work order.** [06A-2](sprints/V2-WO-06A-2.md) was [dispatched](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30#issuecomment-7636647984) on `sprint/S-05-invoices` in draft [PR #30](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/30). The PR is the record for Developer acknowledgment, implementation, report and exact-head review. Only the two Tech Lead documents were present at dispatch. 06A-3 covers settlement and grace enforcement. 06B and the [delivery map](owner/V2_DELIVERY_MAP.md) retain their scope. The [first-business preflight](owner/V2_HOSTED_EXECUTION_PLAN.md) uses merged `5c3fae2` and the ten pending migrations through 024.

The preserved ff3 tests/docs were selectively integrated; no stale source tree replaced PR25. WO05A's32 image payloads remain unpublished. Root inspected every original capture and independently recomputed their metadata; the [text-only index](evidence/S-04-owner-operations/README.md) is accepted under the narrow storage exception. The existing screenshot-publication decision remains separate; no alternate upload route is authorized.

Keep pay-at-venue; the gateway remains deferred. Before ready-to-sell status, prove owner onboarding, a real guest email code, booking plus same-booking QR check-in after reload, and venue isolation in the [protected hosted rehearsal](owner/V2_HOSTED_EXECUTION_PLAN.md). No live-data change or public launch follows from fixture results.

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

