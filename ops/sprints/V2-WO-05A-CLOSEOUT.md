# WO05A closeout · Reviewed owner operations and Preview email boundaries

**READY after accepted PR25 and healthy main.** Continue the existing Developer on `sprint/S-04-owner-review`; one implementation PR. This closes the preserved review work without overwriting the accepted GuestHold repair.

## Verified baseline and preserved work

PR26 source `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df` passed all seven jobs in [run48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817). Root inspected all32 generated captures. PR26 was merged externally into d9558bb5, whose main CI passed. The later integration `ff3f40c46d8c53ea4e5591fbc139e1161c346d10` had no CI because that PR was already closed.

PR25 then repaired GuestHold and was accepted at1233bed, run48801005914, squash-merged64ad53d. Do not restore old GuestHold or guest/owner/ticket-browser files from ff3. Root compared the ff3 source/migration tree with d955 and found it identical; its remaining delta is tests and documentation.

## Ordered work

1. Carry only the three reviewed Preview email boundary-test files and package-script wiring from ff3. Preserve all PR25 source/tests. Remove the random UUID substring assertion whose incidental characters can collide with an OTP; exact proof-only response shape remains the actual boundary.
2. Execute actual POST route and disposable PostgreSQL tests for default-off/production/mixed/incomplete settings, single-recipient allowlist, private cookie/proof-only response, sanitized failure, actual database cooldown and successful later retry. The test-only fetch adapter intercepts the fixed external provider endpoint and rejects other external delivery. CI must never send real mail.
3. Reconcile `docs/PRODUCT_SPEC.md`, architecture, email/owner contracts, progress and the WO05A report with the accepted product directive and current source. Replace stale commission/gateway/account-first assumptions with the Owner's subscription, guest and pay-at-venue direction. Do not invent real prices, legal terms or provider acceptance.
4. Publish only the metadata index for the32 captures already inspected at d286/run48788724817, under the [narrow evidence-storage exception](../DECISIONS.md#wo05a-evidence-storage-exception--11-december-2026). No image bytes, base64 payloads, nonexistent local image links or claims that the captures are committed. Record exact source/run/regions/viewports/themes/bytes/hashes and the actual CI evidence location. Preserve the pending specific image-publication decision.
5. Report actual new-source checks and resolve the source/review closeout. Record PR25's final exact-head and merged-main verification in `docs/PROGRESS.md`, retain explicit hosted NOT RUN items, and identify WO05B as next implementation after acceptance.

## Acceptance

Run every required job on the frozen candidate: lint, strict typecheck, unit, actual PostgreSQL, production build, HTTP/browser/axe and Lighthouse. Read actual failures rather than weakening assertions. Verify the separate exact-source Vercel preview build. Existing owner/closure/calendar and both-width guest/QR journeys remain green.

Use `ops/reports/V2-WO-05A.report.md` for the consolidated result. Root reviews the delta and evidence, merges under existing authority only when all required checks pass, then verifies main. Developer does not merge. Do not change workflows/checks/protection, publish images, configure providers, mutate hosted data or claim real mail delivery.

The next configuration slice remains [WO05B](V2-WO-05B.md). It is prepared while this closeout runs, then dispatched after acceptance and healthy main; no second active implementation PR.
