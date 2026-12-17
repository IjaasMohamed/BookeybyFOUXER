STATE: READY_FOR_REVIEW

# WO-09A · Language, offline safety and public search

[Draft #48](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7798811250) · [Receipt](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7798873860) · [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/54e915b4523603d9003454b68f079325bc087fbc) · [Current PR checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48/checks)

Canonical fetch and push verified. [Healthy main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49999249243) `3ed805ae24b40d5569012305502d257eb60a2641`. Clean assignment `e230064a0eda42a80bea58eb2f5b99ff2cfc90af` advanced to the sole ownership record `eb1b7945023f5c5304fd3107a7ed211b29068a11`. Tested application and test source `54e915b4523603d9003454b68f079325bc087fbc`. The closeout adds documentation and text evidence only.

## DONE

- [Language settings and trace](../../docs/LOCALIZATION.md) cover guest preference, opt-in customer language, local fonts and English fallback. [Inventory](../../docs/COPY_INVENTORY.md) includes shared dialogs, labels, validation, service errors and notification templates.
- The [offline page and worker](../../public/sw.js) use six fixed assets. An update does not reload the booking form. Failed installation retains the prior version. Disconnect hides available slots and reconnect refreshes them.
- Tightened session cleanup and private response headers. Explicit guest links retain their existing online authority. No booking, ledger, permission or idempotency rules changed.
- [Migration 040](../../supabase/migrations/20261217004000_public_index.sql) projects one eligible unit per venue. Server HTML, structured data and sitemap honor withdrawal. Indexing defaults off.
- [CI](../../.github/workflows/bookey.yml) checks catalogue drift and replays the [production browser](../../tests/integration/localization-browser.test.mjs) and [server](../../tests/integration/localization-index.test.mjs) cases. [32 reviewed captures](../evidence/S-06-localization/captures.json) have text provenance in Git and masked replay in CI.

## TESTS

[Reproduction, review and output tails](../evidence/S-06-localization/README.md) · [Digests](../evidence/S-06-localization/SHA256SUMS)

| Local check | Result |
| --- | --- |
| Catalogue, lint, production build and typecheck | PASS. 112 files, 1,590 English candidate literals, 400 generated draft pairs. The remaining 1,190 candidates have no draft pair. Counts include fragments and constants. |
| Evidence | PASS 1,500 local links. 18,691 of 2,000,000 bytes for this work order. All sprints total 11,136,965 bytes. |
| Vitest, disposable PostgreSQL and production booking HTTP | PASS 86/86, 1,486/1,486 and 50/50. Includes RLS, concurrency, populated upgrades, gateway privilege and preservation of a confirmed booking after withdrawal. |
| Targeted language, worker and search | PASS 5/5. 36 layout checks across 360/768/1440/3840 px. 18 focused axe runs without violations. Real local glyphs in Sinhala and Tamil, keyboard selection, saved preference isolation, English fallback and QR names. |
| Existing customer, motion and E2E | PASS 1/1 with 72 focused checks, 4/4 with 32 focused checks and 38/38 E2E. |
| Lighthouse | PASS three mobile trials per route. Home median 99, LCP 811 ms, CLS 0. Demo search 99, LCP 806 ms, CLS 0. |

The deliberately dropped hold reply spanned a worker upgrade. Explicit retry reused the same key and selected instant. The exact LKR amount persisted across scripts. Reopening yielded the same ticket. The database had one confirmed reservation, one booking operation and one claim. Two fictional customers used one profile. Back, reload, capability and inventory navigation exposed only the generic offline page. The six cached payloads matched their anonymous originals. Separate worker-bypass checks could not restore private pages.

The local venue rehearsal checked zero reviews and missing coordinates, then three approved reviews at 4.2/5. Siblings shared one canonical. Delisting, pending approval, suspension, unpublishing and a warm moderation hold removed withdrawn entries on the next read. Invalid origin, missing resource and failed index lookup did not publish listing metadata.

During development, corrected the test ledger name, accounted for mandatory public sitemap revalidation, restored the guest-code header contract and fixed the browser fixture selectors. An early offline test timed out. The final harness bounds offline probes and reconnects before teardown. All above counts are from passing runs.

## Review corrections

[Initial CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50007451146) exposed a calendar sign-out race. Reusing the sending tab’s broadcast listener fixed that reload. [Seven checks passed](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50010335136) on `db029d1` before the [independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7800361685) identified two more gaps.

1. A peer sign-out or sign-in now replaces the unfinished reservation form synchronously and invalidates pending replies. Before verification, no contact or code values persisted at dispatch, after reconnect or after reload. Zero booking writes. Delayed code and hold replies did not restore sensitive state. Only one deliberate hold was recorded in the delayed-hold case and no confirmation. A network or worker change preserves the same customer's recovery identity.
2. [Required render bindings](../../scripts/required-copy.json) protect 350 JSX uses and 41 feedback sites independently of the literal inventory. Six negative checks caught missing or bypassed copy. Rendered checks in English, Sinhala and Tamil exercised unavailable venue, invalid customer code and reissue, paused session and keyboard retry, staff/admin rejection, input names and ticket payment status. No constants are counted as translated screens.

Locally reran lint, catalogue, build, typecheck, 86 unit tests, 5 WO-09A tests, [2 calendar cases](../evidence/S-06-localization/calendar.txt) and [4 ticket cases](../evidence/S-06-localization/ticket.txt) on `54e915b4523603d9003454b68f079325bc087fbc`. The existing customer journey also passed after the privacy fix, before the final payment-label adjustment. Other local tails above are from `3c7b89dd388ed66b842934b976bfacf110d0dd06`.

GitHub CI is recorded by the [PR checks for the submitted head](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48/checks). Verify the head SHA and the required aggregate there before accepting. At report creation the closeout commit has not yet run in Actions.

## NOT RUN

Native-speaker review, legal approval, physical device installation, hosted migrations, hosted Auth/Storage/Broadcast, external notification delivery, live benefits, payment gateway, external indexing and customer publication. No hosted settings changed. All metadata rehearsal used loopback.

## RISKS AND OWNER ACTIONS

English remains the reference. Technical checks do not establish translation accuracy. Before localized release, obtain native-speaker approval for authentication, booking, payment, cancellation, refund, accessibility and notification copy. Owner/legal review of exact terms follows WO-09B. Keep the public origin blank pending domain and launch approval. The dedicated venue experience remains WO-10A.

The current [publication decision](../owner/OWNER_DECISIONS.md) keeps screenshot bytes out of the repository. No Owner action blocks software review. Keep the draft open for independent Tech Lead review.
