STATE: READY_FOR_REVIEW

# WO-07B · Verified reviews, League and venue history

[Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770073696) · [Sole receipt and proposal](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770183963) · [Fixture agreement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/41#issuecomment-7770210617) · [Replacement PR #42](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42)

Verified canonical origin, [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49290649932) `b304981accdc23ca200cede7df9254a11c0ba0a2`, scope `d59a845811fd18abc2e984bf6e6d65295df94b65` and no competing claim. Fast-forwarded the assignment record `0d268ea` before implementation. PR #41 was externally merged at that record during development. Main `37e1280` has its identical tree. The Owner authorized a replacement draft from the same branch. Check the [submitted head and CI artifacts](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42/checks) before acceptance. [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/73bb37acb01db8e26b1aa5cf4fd3e0ca125a9a02) `73bb37acb01db8e26b1aa5cf4fd3e0ca125a9a02`. The following commits change documentation, evidence and configuration screenshot encoding only.

## Configuration evidence correction

[Tech Lead finding](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42#issuecomment-7771006040) · [Initial job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49797518125/job/153421170896) · [Correction `7ff45039cf0c1a78e7987243e74add507eee1b07`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/7ff45039cf0c1a78e7987243e74add507eee1b07)

Five jobs passed on `54a4589`. The configuration browser cases passed before their combined images exceeded the 1,900,000-byte limit in step 14. Later browser steps including WO-07B were NOT RUN in that attempt. The Tech Lead confirmed the failed limit. Direct CI log and artifact downloads here returned 403.

JPEG quality changed from 40 to 34 for the existing configuration suite. No change to masks, coverage, assertions, full profile content, size gates or the 60 WO-07B WebPs. Both local runs passed all four configuration cases. The original set totaled 1,910,055 image bytes locally. The corrected set matched all 60 names, dimensions and metadata files. The largest image measured 66,746 bytes. Lint and typecheck passed again. The unchanged packaging command left 127,642 bytes of headroom.

```text
$ BOOKEY_CONFIGURATION_CAPTURE=artifacts/configuration node --test tests/integration/configuration-browser.test.mjs
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 250836.567909
$ node scripts/configuration-evidence.mjs
Configuration captures: 60; image bytes: 1772358
```

## DONE

- Added [035](../../supabase/migrations/20261216003500_reviews_league.sql) with eight private RLS tables. Current claim, explicit completion and role checks govern immutable review revisions, moderation and venue replies.
- Connected customer, FOUXER, venue and public views. The five category means and overall score include approved eligible visits only. [Trace and rules](../../docs/REVIEWS_LEAGUE.md)
- Reconciled points from authoritative visits and payment entries. Tested corrections with and without a review. The real programme stays disabled.
- Scoped customer history to one venue, distinguished unclaimed visits and limited booked value to the owner.
- Added [CI tests](../../.github/workflows/bookey.yml) and [60 masked region captures](../evidence/S-06-reviews-league/README.md) at 360 and 1440 px in both themes.

## TESTS

Local production build, disposable PostgreSQL 17.12 and synthetic providers. [Environment](../../docs/ENVIRONMENT.md)

| Check | Executed result |
| --- | --- |
| Build, typecheck, lint | PASS all three. Vitest 76/76 in 16 files. |
| [Full PostgreSQL](../evidence/S-06-reviews-league/suite.txt) | 1,468/1,468. [Focused](../evidence/S-06-reviews-league/database.txt) 10/10 including migration, grants, concurrent completion/claim, decision/correction, duplicate review, out-of-order full return, account revocation, self-booking, role and venue boundaries. |
| [Hand reconciliation](../../docs/REVIEWS_LEAGUE.md#synthetic-league) | Expected and observed net 10, 10, 10, 0, 0. One +10 and one −10 at policy 1. Policy 2 separately reached Diamond at 20. |
| [Production HTTP](../evidence/S-06-reviews-league/http.txt) | 4/4 with forged input, tenant denial, stale revision, replay, escaping and private field checks. Booking HTTP 50/50. |
| [Chromium](../evidence/S-06-reviews-league/browser.txt) | 1/1 with 60/60 focused axe and layout checks. Keyboard, reduced motion, missed response, visible approval, reply, foreign denial, stale correction recovery, public removal and Bronze. Existing customer journey 1/1 with 72 focused checks. Playwright E2E 38/38. |
| Evidence | 65/65 SHA-256 checks. 1,023 internal Markdown links resolved. This folder is 1,232,897 of 2,000,000 bytes. All sprint evidence totals 8,657,939 bytes. |

Resolved during verification. A two-slot fixture overstated the agreed charge. The single-slot case asserts both raw amounts. Updated upgrade counts for 035 and selected a specific booking in the moderation assertion. Fixed the initial type guard and Playwright context setup. The browser now exercises the stale moderator response after the venue replies.

## RISKS AND NOT RUN

Free-text filters cannot reliably detect all disclosures. Keep moderation and current role checks. The fee-first example is synthetic. Existing offline records lack component allocation. Corrections preserve original attendance and financial history.

Hosted Supabase, pilot 024, live delivery, money movement, commercial benefits, customer deployment and local Lighthouse were NOT RUN. GitHub CI is separate from local results. Require seven successful jobs on the exact review head. No merge or release by the Developer.

## OWNER ACTIONS

None for software review. Keep commercial settings and publication off pending separate approval.
