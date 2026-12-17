STATE: READY_FOR_REVIEW

# WO-10A · Discovery, venue and guest booking

[Draft #50](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50) · [Assignment](../sprints/V2-WO-10A.md) · [Ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7804644278) · [Review evidence](../evidence/S-07-discovery/README.md) · [Trace](../../docs/DISCOVERY.md)

Started from accepted main `8e0b38c`, scope `8e6a333`, then fast-forwarded through the Tech Lead acknowledgment `1926e95`. Original tested source [`1f4c270bf72c31403787010aa97636196e0fa319`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/1f4c270bf72c31403787010aa97636196e0fa319). First correction [`9230f440cd2b841bfd6c37ab169672075d553d13`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/9230f440cd2b841bfd6c37ab169672075d553d13). Review requires all seven [checks on the actual draft head](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50/checks).

## DONE

- Matched public city/area and sport with time, party, unit count, prices, cancellation, facilities, rating, distance and opening filters. Added ordered list, grid, local map, recent sport history and account favourites.
- Kept canonical metadata independent of the exact booked unit. Server-rendered the approved gallery, rates, availability, reviews, Q&A and links. Checked withdrawal after warm-up.
- Added verified questions, tenant-only replies, audited moderation and revision conflicts. Reused the private details, scoped export and deletion contracts for supplied guest data.
- Reconciled a 10:00 second-court booking, refreshed server quote, late configuration edit, reload, explicit agreement, ticket, receipt, QR, calendar, sharing and desk check-in. The final fixture total is LKR 4,052.00.
- Moved initial checkout options into SSR after the first three mobile checkout runs produced median 70, 3837 ms LCP and 0.292 CLS. Kept polling, OTP, idempotency and transactional checks.

## Recent search review

[Initial measurement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7807889554) · [Horizontal movement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7808158261) · [Tested source ab859c1](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/ab859c161f0eaf4d11c859cdd0ed48c6c20ab1c5) · [Redacted measurements](../evidence/S-07-discovery/history.txt)

The first fix stabilized the list vertically but previous sports still moved Clear searches. The button now precedes the links. A local intermediate build still shifted when the count changed width. The count now has fixed space. Each link scrolls fully into view on Tab. Clearing with Enter removed storage and all four links. Server rendering, hydration and clearing produced identical geometry. At 360px the long label wrapped to two lines and the button stayed at x=203.1875. At 3840px it stayed at x=1489.0625 with a single line.

Original observer and zero-shift assertion intact. The catalogue roll had zero shifts. Two batches of eight populated-history transitions per width recorded zero shifts across all 32 observations. Discovery 11/11 including enabled and disabled sessions, motion 5/5, unit 88/88, copy, lint, typecheck and production build passed. Evidence passed with 1,628 links, 27,335 sprint bytes and 11,195,850 aggregate bytes. Developer Windows rerun NOT RUN.

## Public account review

[Review request](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7807555905) · [Tested source 450caf0](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/450caf0685dfdeb8ed03651a36d6b8595b8d721a) · [Redacted checks](../evidence/S-07-discovery/account-switch.txt)

At 360px, the venue and two-unit results now discard superseded reads and reset feedback and drafts on session changes. Only the original scope can submit a question or save a venue. Two authorized A responses released after B refreshed produced zero saved buttons for B. A tab missing the sign-out event sent A's scope with B's cookie and received 401. A replayed save also returned 401. PostgreSQL retained only A's favourite and zero questions. B's fresh save marked both units and one fresh question belonged to B. Its late completion after logout displayed no success. No API or database policy changes.

[Previous workflow](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50063100070/job/154339240036) stopped at the motion step. Downloading the job log was forbidden. Local reproduction found one shift during the roll. Reserving the favourite slot and keeping recent sports in a single scrollable row produced zero shifts in that single run. Existing motion and account assertions are unchanged.

Local checks passed on 450caf0. Discovery 10/10 with 29 masked captures, motion 4/4, customer 8/8 including 72 axe and fit checks, unit 88/88, copy, lint, typecheck and production build. The initial concurrent customer run failed at the ticket denial assertion on line 179. Its isolated replay and the unchanged full customer suite passed. Cause unverified. Evidence passed with 1,626 links, 23,247 sprint bytes and 11,191,762 aggregate bytes. Final-head CI is tracked on the draft.

## Guest-only correction

[Workflow 50057610016](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50057610016/job/154320136420) passed privacy and discovery but failed the original venue activation console assertion. [Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7807194042). Reproduced two 503 responses from automatic favourite session reads without customer Auth. [Tested source 7165e2b](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/7165e2ba65c0b0356dd6321c8d344b877bcbf0a8) omits private favourite and question controls when that binding is absent. Public approved answers and guest booking remain available. No changes to activation fixtures, endpoint authorization or console assertions.

[Local checks](../evidence/S-07-discovery/guest-only.txt) passed. Production portal 1/1 including decoded reloaded QR, same-venue attendance, unchanged held fee and later guest hold. Activation index 32 captures, 887,049 bytes. Guest hold 4/4, Playwright 38/38, discovery HTTP and browser 9/9, unit 88/88, build, lint, typecheck and copy. The disabled case asserts zero account requests through focus events and booking entry. The enabled case saves and removes a favourite and submits an unpublished question. Evidence passed at 1,622 links, 18,413 sprint bytes and 11,186,928 aggregate bytes. The earlier mobile timings and capture hashes refer to their named revisions.

## First review

[Tech Lead rejection](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7805556521) · [Corrected output tails](../evidence/S-07-discovery/review.txt)

Removed the proposed non-refundable fee wording. The filter now checks whether the cancellation window is open. The card explains the actual offline obligation in all three language settings. No financial logic changed. Court B, four players, Parking, 10:00 for 60 minutes and 305000 LKR minor including the 5000 fee. Two independent HTTP bookings followed the displayed policy through confirmation and cancellation. Both ended at zero balance. Unpaid owed no refund. A full collection left 305000 due back, zero returned and no refund entry.

A single synthetic fix within a 5 km radius retained the same two ordered resource IDs for list → map → grid → list and browser Back. No coordinates appeared in requests, URL, history state, cookies or browser storage. Reload and refusal offer manual recovery without claiming empty inventory.

Correction checks passed locally for build, lint, typecheck, 421 required copy uses, 41 feedback bindings, 483 translation pairs, 88 unit tests, four discovery HTTP tests and three discovery browser tests. Rechecked all 29 masked captures. Corrected three-run mobile medians passed for search (98, 912 ms, 0.014 CLS), venue (97, 955 ms, 0) and checkout (99, 802 ms, 0). Evidence recheck passed with 1,619 internal links, 13,271 bytes for this sprint and 11,181,786 bytes overall. The original local runs below remain attributed to their respective revisions.

## TESTS · original review

| Local command or suite | Result |
| --- | --- |
| Frozen install, copy, build, typecheck, lint | PASS · 418 required uses, 41 feedback bindings, 479 draft pairs |
| pnpm test | PASS · 88 tests in 18 files |
| pnpm test:db | PASS · 1492 including RLS, replay, rollback and independent claims |
| discovery-http and discovery-browser | PASS · 2 HTTP and 2 browser scenarios, 29 axe scans, 0 violations under the tested tags |
| pnpm e2e | PASS · 38 |
| Earlier regression · pnpm test:booking-http and guest, index, motion, terms and ticket browsers | PASS · 50 HTTP, 18 browser tests before the SSR change |
| scripts/discovery-performance.mjs · three mobile runs per populated route | PASS medians · results 99 / 939 ms / 0.014 CLS, venue 96 / 997 ms / 0, booking 99 / 974 ms / 0 |
| scripts/check-evidence.py | PASS · 1,617 internal links, 10,157 / 2,000,000 bytes for this directory, 11,178,672 bytes across sprints |

[Output tails](../evidence/S-07-discovery/checks.txt) · [Measurement batches](../evidence/S-07-discovery/mobile.txt) · [Reviewed capture hashes](../evidence/S-07-discovery/captures.txt). The first DB matrix omitted the new table, and axe flagged pin labels. Both were corrected and rerun. The post-change batch concurrent with DB and browser workers missed the results score budget at 72. Isolated medians passed. One isolated checkout LCP reached 3244 ms.

## CI evidence correction

[First closeout](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50048106229/job/154287868695) passed the configuration cases but failed the redacted evidence index. Subsequent browser steps were skipped. Reproduced locally with four passing cases and 60 images totalling 2,113,580 bytes against 1,900,000 allowed. Encoded the same masked PNG captures with the existing Sharp mozjpeg encoder. All four cases passed again, all 60 dimensions matched and the unmodified checker passed at 1,351,294 bytes. Scoped ESLint and typecheck passed. No raw captures added.

## Second review · gallery test only

The [Windows review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7806011949) saw width zero on one of seven cases after the second alt text appeared. A retry passed. The reviewer reproduced the race by delaying only the local second asset for 550 ms. [Test revision 98ff2d2](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/98ff2d25dc6f34dafb1bc1551f1f3830554e8632) now waits up to ten seconds for the exact second image, current source, successful decode and positive intrinsic dimensions. The injected delay is confined to the fixture response. That gallery correction changed only the test.

[Local output](../evidence/S-07-discovery/gallery.txt) · 8/8 discovery cases passed. Normal gallery continued through actual QR check-in. The 550 ms fixture decoded at 112 × 70 and the missing-image fixture returned 404 with width zero and failed the same assertion as expected. The 29 masked capture checks remain intact. Scoped lint and typecheck passed. Evidence check passed with 1,620 links, 14,379 sprint bytes and 11,182,894 aggregate bytes. Windows rerun by Developer NOT RUN.

## CI follow-up · guest export boundary

[Run 50053932728](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50053932728/job/154307729122) passed configuration evidence, then stopped on the earlier three-key guest export assertion. [Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7806517895) confirms the Windows gallery replay passed independently. [Test correction 9d4b602](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/9d4b602b1579996f42fd072d78fcfa53124fe8c3) keeps application and SQL authority unchanged. [New head workflow](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50/checks) must complete before acceptance.

[Production HTTP test](../evidence/S-07-discovery/guest-file.txt) passed 6/6 including the parent. Scoped lint and typecheck passed. Exact keys are bookings, format, limitPerCategory, questions and supplied. Legacy arrays are empty. Two confirmed bookings used identical email and phone but different supplied names and requests. Each file contained exactly the proved booking and its own unverified details. No account questions, staff notes, other booking IDs or credentials. Wrong cookie, mismatched capability, bad code, expired proof and replay remained denied. Final evidence check passed with 1,621 links, 15,232 sprint bytes and 11,183,747 aggregate bytes.

## RISKS

- The public gateway currently computes matching inventory before display pagination. Large-catalogue load, real GPS accuracy, human language review and real devices are NOT RUN. The map is a country overview. Missing points use the complete list. A new page requires a new explicit location request.
- Recent searches retain only sport IDs. No deal source is configured. The full booking reference is the check-in PIN. It does not authorize changes. A name is required on the selected-time journey. Legacy date-first booking retains optional name entry.
- WO-10B owns atomic group completion. Multiple units are comparison only. Separate claims cannot be presented as one group.
- Hosted database, Auth, Storage, Broadcast, provider delivery, paid services, real venue onboarding, gateway and publication are NOT RUN. No hosted changes or real messages.

## OWNER ACTIONS

None for local review. Screenshot publication, legal text, real rates and fees, provider activation and customer release remain separate decisions. Keep this draft open for Tech Lead review.
