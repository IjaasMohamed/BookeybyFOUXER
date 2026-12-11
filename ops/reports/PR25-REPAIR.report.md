STATE: PARTIAL

# PR25 · Deliberate guest time choice

Existing [PR25](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/25), branch `review/bookey-explicit-start-choice`. Baseline head3215b7e3bb6887fcb7d782d84c4993a47ef9b068 failed JSX parsing in [run48793663322](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793663322). Main d9558bb507a7b6b905019adf9b4744c1368c7fa6 passed all seven jobs in [run48793575352](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793575352). The repair is based on Tech Lead ops parent63712b137b8330b93861c77264069b15581a25a2, a child of3215.

## DONE

- Rebuilt the complete GuestHold JSX from intact main while retaining date/availability polling, closure notices, held-status/countdown refresh and booking recovery.
- Search leaves time blank. Contact/code requests require an explicitly selected currently available time; customer copy says to check email. Polling clears a newly unavailable unclaimed selection without choosing a replacement.
- Submitted intents retain their original key/proof/phone/start independently of fresh UI selection. Recovery metadata never enters the strict booking payload; legacy saved intents default to unknown.
- A matching, explicitly rejected request with no earlier unknown outcome may be retried or restarted. Unknown writes cannot become safe to reset merely from a negative lookup. Per-attempt identity guards prevent a stale response marking a newer request rejected.
- Fixture browser journeys cover blank/non-first/date/stale selection, a post-choice venue-closure rejection, expired-code reissue, wrong-code reload, delayed original/lost success and exact-booking QR check-in after reload at both widths. Existing owner closure and monetary/management assertions remain.

## TESTS

New candidate tests are **NOT RUN at this edit**. Authoritative execution is GitHub CI because the available local checkout is stale and a fresh clone cannot resolve GitHub; no local dependency/test result is claimed.

| Check | Baseline3215 result | Repair result |
| --- | --- | --- |
| Lint | FAIL: unclosed JSX fragment at108 | NOT RUN |
| Strict TypeScript | Blocked by earlier lint step | NOT RUN |
| Production build | FAIL: same parse error | NOT RUN |
| Unit / PostgreSQL | PASS on baseline; not repair proof | NOT RUN |
| Browser / Lighthouse | SKIPPED | NOT RUN |
| Aggregate Bookey CI | FAIL | NOT RUN |

The guest fixtures use real disposable PostgreSQL and MockMailbox only. They deliberately choose a non-first time and assert the persisted span; mutate actual availability and check selection clearing; verify a closure race leaves no reservation or consumed hold; distinguish a known rejected/expired code from an unknown write; delay the original request and lose the later committed reply; and prove reload/late retry retain one reservation without extra verification guesses.

The ticket suite retains mobile/desktop private management and offline collection/refund cases, adding the desk outcome at both widths. It reloads the issued ticket before independently decoding its rendered QR, checks that exact booking in at the venue, reloads the desk, and asserts zero payment entries for check-in. Owner closure assertions remain intact and now explicitly verify blank guest selection before choosing.

## PREVIEW AND EVIDENCE

Baseline Vercel deployment `dpl_EUDhfQWTGRsLGMnXTJXZ975GVWUb` at3215 is ERROR with the same parser failure. The repair's exact-source preview build/status/logs remain **NOT RUN**. A successful preview build will not establish hosted guest booking, onboarding, email delivery or tenant isolation: server bindings remain absent and hosted history still needs its separate gate.

No screenshot payload, workflow/check setting, protection rule, cache setting, provider binding, migration or hosted data is changed. Existing evidence and the separately deferred32-image WO05A publication decision remain preserved. Browser assertions and actual CI logs will supply this repair's execution evidence; no new image publication is claimed.

## RISKS

Only explicit whitelisted route rejections may mark a request rejected, and only if there was no earlier unknown write. A truly unknown request that never reached the server and later loses usable verification can still require recovery/support; this focused repair does not add or claim a new server abandonment fence. It must not offer an unsafe reset that could duplicate a late booking.

The optional Preview email adapter is unchanged and remains disabled/unconfigured. CI sends no real mail. Source/test/evidence closeout at ff3 and the complete configuration/product queue resume after this corrective order.

## OWNER ACTIONS

None for the code repair. Await actual exact-candidate checks and separate preview verification, then Tech Lead review/merge under existing authority. Hosted rehearsal and customer release remain separate; Developer does not merge.
