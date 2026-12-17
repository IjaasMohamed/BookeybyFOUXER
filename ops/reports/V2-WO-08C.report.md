STATE: READY_FOR_REVIEW

# WO-08C · Measured sport motion and interface polish

[Draft #47](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797016821) · [Sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797049561) · [Application source `c91e07a0ef4bbf20bf328fc2c9e9407eb26623cf`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/c91e07a0ef4bbf20bf328fc2c9e9407eb26623cf)

Verified clean checkout, canonical fetch and push, no competing assignment, [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49986932950) `4cb141d068fda8f82d93bbeb2a74708b5c5b837a` and ops scope `2025c1aacb26dbbd1f4cd7fda5b78e352f43c29a`. Measured main before implementation. Fast-forwarded the assignment to `3c800328fbea6c787dca934ef1559464bf0b7120`. Rebuilt the same main in this checkout for the [additional login control](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46#issuecomment-7797260575) and supplementary scores.

[PR #46](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/46) merged at `5a35e7546af1462426e083a15c9b3b984a47a4e6` before the source push. Verified an identical tree to the receipt commit. The Owner approved replacement draft #47 on the same branch for CI and review. No work order or assignment change.

## DONE

- [039](../../supabase/migrations/20261217003900_resource_sport.sql) adds the selected resource sport to the existing public profile. All ten catalogue entries have [original art](../../src/components/sport-scene.tsx), with readable labels and a fallback for a new sport.
- [Optional feedback](../../src/hooks/use-bookey-motion.ts) observes visibility, intersection and live reduced motion. Native dialogs and the existing request recovery path remain independent. No new dependency.
- Stabilized the workspace and guest loading states. The calendar shows actual totals, readable channels and a brief cue on a positive arrival. An unknown creator stays unknown.
- Reused the fictional League ledger notice. A completed visit reached Silver once. Reopening, refreshing, reloading and reversing to Bronze produced no additional award or effect.
- Added a [production browser CI step](../../tests/integration/motion-browser.test.mjs), [repeatable measurements](../../scripts/profile-motion.mjs), [trace](../../docs/MOTION.md) and [architecture](../../docs/ARCHITECTURE.md#sport-identity-and-operational-motion).

## TESTS

[Environment](../../docs/ENVIRONMENT.md) · [Reproduction, raw samples and screen matrix](../evidence/S-06-motion/README.md) · [Exact-head checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47/checks)

| Check | Local result |
| --- | --- |
| [Lint](../evidence/S-06-motion/lint.txt), [build and typecheck](../evidence/S-06-motion/build.txt), [Vitest](../evidence/S-06-motion/vitest.txt) | PASS all three commands and 81/81 tests in 17 files. Lint caught a hook below an early return during development. Moved it above the return and reran. |
| [Disposable PostgreSQL](../evidence/S-06-motion/database.txt) | 1,485/1,485 including forward upgrades, guest sport projection, RLS and concurrency |
| [Booking HTTP](../evidence/S-06-motion/http.txt) and [E2E](../evidence/S-06-motion/e2e.txt) | 50/50 and 38/38. Four servers exited during an overlapping build on the first HTTP run. Reran after build completion. |
| [Motion](../evidence/S-06-motion/motion.txt) | 4/4 with 32 focused axe and fit checks, zero violations at 360, 768, 1440 and 3840 px in both themes. 16 WebP region captures. |
| [Stalled import](../evidence/S-06-motion/observations.txt) | 4× CPU, 150 ms latency. With the chunk still pending, retained time and email, entered the Mock code, submitted one hold and confirmed once. One matching persisted reservation. Countdown advanced, LKR total stable, ticket reopened after reload. Separately aborted the module and reached the start selector. |

[Observed timing](../evidence/S-06-motion/observations.txt) in page milliseconds. Roll 94–1016, counter 4583–4772, arrival 4583–4822, first drawer 5342–5556 and tier 236–525 on their respective pages. Zero layout shifts during the sampled roll, counter or arrival. Simulated document visibility and real off-screen scrolling each paused the same kick. It resumed twice, then settled on a reduced-motion change without replay. Initial reduced mode requested no effect chunk. While the calendar response was gated, Add booking remained enabled. The footer and tools stayed out of the viewport. Escape remained blocked during save, then returned focus to the recorded reservation. [Short keyboard replay](../../docs/MOTION.md#replay).

## Matched mobile measurements

The original dark main header omits theme, device scale and calendar URL. Dark, DPR 1 and `/business` are method notes from the probe. The original samples and their recorded revisions are unchanged.

Three cold trials per cell, median main → candidate. A single value means unchanged. Times in ms from navigation, bytes from local CDP transfers. Synthetic Colombo discovery, guest date and authenticated owner timetable use the same inventory and day. Active allows motion. Light repeats the Tech Lead profile on Chromium, including a signed-in reload of `/business/login`. The [method](../evidence/S-06-motion/README.md#comparison-method) lists the inputs, observed DOM results, profile differences and separate Lighthouse settings.

| Route | Preference | Requests | Transfer B | Script B | LCP ms | CLS | Input ms | Result ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| discovery | active | 15 → 16 | 232534 → 239197 | 159111 → 164731 | 440 → 436 | 0 | 509 → 464 | 580 → 531 |
| discovery | reduced | 15 | 232534 → 235298 | 159111 → 160832 | 468 → 412 | 0 | 514 → 437 | 569 → 488 |
| booking | active | 17 → 19 | 251350 → 257263 | 177677 → 182781 | 492 → 436 | 0.01539 → 0.00013 | 2312 → 2240 | 2652 → 2570 |
| booking | reduced | 17 → 18 | 251350 → 253364 | 177677 → 178882 | 464 → 444 | 0.01539 → 0.00013 | 2283 → 2206 | 2659 → 2542 |
| calendar | active | 22 → 23 | 289033 → 291263 | 213993 → 215411 | 416 → 424 | 0.48116 → 0 | 2846 → 2799 | 3178 → 3086 |
| calendar | reduced | 22 → 23 | 289033 → 291263 | 213993 → 215411 | 416 → 404 | 0.48116 → 0 | 2786 → 2809 | 3116 → 3163 |
| light discovery | active | 15 → 16 | 232529 → 239197 | 159111 → 164731 | 448 → 420 | 0 | 488 → 421 | 565 → 474 |
| light booking | active | 17 → 19 | 251350 → 257263 | 177677 → 182781 | 444 → 424 | 0.01539 → 0.00013 | 2310 → 2224 | 2705 → 2519 |
| light login reload | active | 22 → 23 | 289072 → 291302 | 213993 → 215411 | 356 → 392 | 0.48116 → 0 | 2414 → 2479 | 2685 → 2725 |

| Lighthouse mobile | Performance | LCP ms | CLS |
| --- | ---: | ---: | ---: |
| discovery | 99 → 98 | 807 → 801 | 0 → 0 |
| booking | 100 → 99 | 811 → 814 | 0.01657 → 0 |
| calendar | 79 → 100 | 789 → 761 | 0.46257 → 0 |

Evidence checks passed. 35/35 SHA-256 digests and 1,323 internal Markdown targets verified. This evidence directory uses 115,725 / 2,000,000 bytes including its manifest. All sprint evidence totals 11,118,274 bytes.

The existing home and DEMO search checks both scored 99 on the candidate, with LCP 800 and 861 ms and zero CLS. The supplemental main budget failed on the calendar. The candidate passed every median gate (score ≥85, LCP <2,500 ms, CLS <0.1). [Existing Lighthouse job on main](../evidence/S-06-motion/main-perf.txt) · [Candidate](../evidence/S-06-motion/perf.txt).

The two footer shifts on main contributed 0.13548 and 0.27222. A further 0.07346 occurred around timetable readiness. After reserving the workspace, an intermediate reduced trial still reached 0.10392 when desk tools moved twice. The [element bounds](../evidence/S-06-motion/shift-check.jsonl) identified the tools. Reserving the timetable during reads eliminated the remaining calendar shift in all nine trials. Reusing the guest instruction line removed the form and footer movement. A residual 0.00013 occurred inside the native date input when filled, also present on main and under reduced motion.

The active search and booking trials transferred 3,899 more script bytes than reduced mode. Calendar navigation triggered no extra animated total. The median first booking input was accepted earlier on every matched profile. Light calendar input took 65 ms longer and dark reduced calendar input 23 ms longer. Three observations cannot establish a causal timing difference. The gated import test verifies checkout independence directly.

## Review correction

The [Tech Lead](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7797811563) reproduced a Windows drive-path import failure. [Probe `2a9208aee477fb4a00ccf3ea2bfc63ceb197479e`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/2a9208aee477fb4a00ccf3ea2bfc63ceb197479e) converts both resolved module paths to file URLs. No changes to the application, settings, gates, counts or assertions. Node syntax and scoped lint passed. Two Windows-format paths with spaces round-tripped on Linux. [Separate score replay](../evidence/S-06-motion/scoresReplay.jsonl) passed 9/9 trials on Linux with identical settings. Median score / LCP / CLS by route was discovery 99 / 807 ms / 0, booking 100 / 809 ms / 0, calendar 99 / 763 ms / 0. Native Windows execution was NOT RUN here and awaits independent replay.

## RISKS AND NOT RUN

Local results cover synthetic fixtures in Chromium. Document hiding was simulated. Physical devices, other browser engines, hosted migration, Auth, Storage, Broadcast, real venues, live benefits, external sends, payment gateways, spend and publication were NOT RUN. No hosted verification is implied. The remaining legacy browser suites were NOT RUN locally. Review the seven final-head CI checks before acceptance. No real customer or account data is included.

## OWNER ACTIONS

None for software review. Keep real delivery, League activation and release behind existing approvals.
