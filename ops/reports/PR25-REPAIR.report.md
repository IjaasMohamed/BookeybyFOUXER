STATE: READY_FOR_REVIEW

# PR25 · Deliberate guest time choice

Existing [PR25](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/25), branch `review/bookey-explicit-start-choice`. The baseline `3215b7e3bb6887fcb7d782d84c4993a47ef9b068` failed JSX parsing in [run48793663322](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793663322). The repair preserves main `d9558bb507a7b6b905019adf9b4744c1368c7fa6` and the Tech Lead ops parent `63712b137b8330b93861c77264069b15581a25a2`.

Application checkpoint `82a33d440ac3b52cb4a286b3a636ebbd0c5af08d` was exercised by [run109 / 48799247976](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48799247976). This submission also replaces the remaining synthetic-address instruction with neutral verification guidance and adds an actual denied-address browser assertion. **Those final changes' exact-head CI and preview are pending at this commit.** READY_FOR_REVIEW submits the completed patch; acceptance requires the resulting frozen head's full green checks and exact-source preview. No unrun check is reported as passed.

## DONE

- Restored the full GuestHold JSX from intact main, retaining date/availability polling, closure notices, held-status/countdown refresh and booking recovery.
- Search leaves time blank. Contact/code requests require a deliberate currently available selection. Polling clears a newly unavailable unclaimed choice without choosing a replacement; email instructions contain no synthetic-mailbox directions.
- Pending submissions keep their original key/proof/phone/start separately from fresh selection. Client recovery metadata stays outside the strict API payload; legacy saved intents remain unknown. Matching-attempt guards prevent a stale response changing a newer intent's rejection state.
- Known terminal rejection with no earlier unknown write permits reissue or another time. Negative recovery alone never permits unsafe reset. Tests cover post-choice closure rejection, expired/wrong-code handling, delayed original delivery and a lost committed response without extra guesses or duplicate reservations.
- Both 360px and desktop journeys deliberately choose a non-first time, reload the issued ticket, independently decode the rendered QR and check in that exact persisted booking. Existing owner closure, management and payment/refund assertions remain.

## TESTS

The following results belong to application checkpoint `82a33d440ac3b52cb4a286b3a636ebbd0c5af08d`, not the later documentation/copy commit. CI uses the pinned Node24 toolchain and synthetic disposable PostgreSQL/MockMailbox. Local commands are **NOT RUN**: the local checkout was stale and fresh clone DNS was unavailable.

| Check | Actual run109 result |
| --- | --- |
| Lint and strict TypeScript | PASS: `pnpm lint`, `tsc --noEmit`; 305 documentation links checked |
| Production build | PASS: compilation and 18 generated pages |
| Vitest | PASS: 48 tests in 13 files |
| PostgreSQL | PASS: 894 tests, zero failed/skipped/cancelled |
| Browser / axe | PASS: HTTP18; owner4; calendar2; ticket/QR4; portal1; guest2; public38; zero failures/skips |
| Lighthouse mobile | PASS: home/search medians 100/100; LCP 774.8953/780.87285 ms; CLS 0/0 |
| Aggregate Bookey CI | PASS: all seven jobs succeeded |

[Browser job150032830174](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48799247976/job/150032830174) runs actual production-server HTTP and browser flows. The guest tests mutate real availability, verify a venue closure rejects an initial claim without consuming the challenge, prove expired-code reissue, drop a request before delivery, lose a committed response, and deliver the original request later. Reservation identity, span and OTP attempt counters are checked directly.

The four ticket cases retain mobile/desktop money-management regressions and execute QR-to-desk check-in at both widths. `zbarimg` independently decodes the rendered QR after reload. The stored booking remains confirmed with recorded check-in; scanning records no payment. Owner closure journeys still prove preserved bookings and cancelled holds.

The terminal rejection whitelist was compared to current route/SQL contracts: 403 `invalid_or_expired_code`; 409 `slot_conflict` (23P01) and `venue_closed` (BK409); 422 `not_bookable`, `outside_hours`, `minimum_duration`, `missing_price` and `pay_at_venue_disabled` (BK422). Unknown earlier outcomes override all reset eligibility.

## PREVIEW AND EVIDENCE

The Tech Lead independently verified Vercel deployment `dpl_9nhBSSvTp57odhV7zT329vKh4F6m` at exact source `82a33d440ac3b52cb4a286b3a636ebbd0c5af08d` as READY, and inspected its compilation/typecheck/deployment logs. [Preview](https://bookey-or6onvr52-ijaas-projects.vercel.app). Home/search returned HTTP200; search explicitly reported unavailable live inventory. The baseline deployment `dpl_EUDhfQWTGRsLGMnXTJXZ975GVWUb` was ERROR.

This establishes a preview build, not hosted booking, onboarding, email delivery or tenant isolation. Hosted functional checks remain **NOT RUN**; server bindings, database upgrades and live delivery retain their separate gates. No migration, workflow/check configuration, protection, cache setting, provider binding or hosted data changed.

No new screenshot payload is published. Existing evidence remains intact; the separately deferred 32-image WO05A decision is preserved. Actual CI assertions/logs are the repair's execution evidence.

## RISKS

A truly unknown request that never reached the server and later loses usable verification can still require recovery/support. This focused repair does not add or claim a server abandonment fence, and cannot safely offer reset solely because a lookup found no result. Known rejected verification and booking conflicts do have the tested reissue/reselection path.

The optional Preview email adapter remains unchanged and disabled/unconfigured. CI sends no real mail. The preserved `ff3f40c46d8c53ea4e5591fbc139e1161c346d10` boundary-test/docs closeout must be selectively integrated after this repair; it is not part of these results.

## OWNER ACTIONS

None for this repair. Tech Lead must review the final frozen head after all required CI and its separate preview pass. Hosted rehearsal and customer release remain separate; Developer does not merge.
