STATE: READY_FOR_REVIEW

# WO-09B · Privacy requests, consent and policy review

[Draft #49](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49) · [Dispatch](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7802393510) · [Sole receipt](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7802462173) · [Checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49/checks)

Verified canonical fetch and push, [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50019298746) `1f49565b1d2844b5f3b58ec2373daf690fe368d2`, clean scope `5495aabedca8c29dfa90df2867e316acffc640cd` and fast-forward to `f51c08f1f60fb44a1fdc5397106bd61a15d696de`. Original tested source [`5daea516d55f577d89e1e2003b95249e13e8ae0f`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/5daea516d55f577d89e1e2003b95249e13e8ae0f). Closeout adds only documentation and redacted evidence. Require green CI for the actual submitted head before acceptance.

## First review correction

[Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/49#issuecomment-7803333065) · [Corrected tested source `492a3112c2bcd2d1034d5780ff29668fb7bd0052`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/492a3112c2bcd2d1034d5780ff29668fb7bd0052) · [Results](../evidence/S-06-privacy/README.md#first-review)

Both endpoints return a distinct terms conflict. Checkout invalidates the old acceptance and presents an in-place refresh even when the first edition appeared during the hold. No automatic submission. [Five production browser replays](../evidence/S-06-privacy/rterms.txt) passed. Guest and account cases covered first and replacement publication, Sinhala and Tamil prompts, keyboard operation, unchanged non-first instant and amount, no stale writes and one final operation key. Guest claims stayed at zero. Saving made exactly one claim for the active account. A fifth replay lost the committed response and recovered that claim with the same key.

On the correction, lint, typecheck, build, 88 units, 18 database and HTTP checks, five language and offline checks and five terms replays passed. Copy now covers 391 required uses, 41 feedback bindings and 443 draft pairs. The table below records the original local run. The independent delayed-download result is the Tech Lead’s observation on the previous head. The correction leaves the file and worker paths unchanged.

## DONE

- [Isolated security patch](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b2ea736018bb219f5f6afec57a3fe1db5e77b4f4) moved Next and its lint package from 16.5.0 to [16.5.2](https://github.com/vercel/next.js/releases/tag/v16.5.2). Lock review found only the Next family changed. [Local configuration and access limits](../../docs/ENVIRONMENT.md).
- Published two fictional booking editions. Each confirmed ticket retained its own agreement. A material privacy change requires fresh choices. Withdrawing marketing kept essential service available. Tracking stayed off.
- Verified scoped profile correction and bounded downloads. Similar accounts booked different businesses. The file contained one owned booking, zero foreign bookings and zero forbidden markers. Download failed after identity switch, profile revision, suspension, expiry and logout. Guest proof needed a fresh code and the ticket.
- [Reviewed closure](../../docs/PRIVACY.md) blocked on a booking, dispute, refund, unpaid balance, missing policy and retention. One partial failure rolled back. Two concurrent retries completed once, revoked two sessions, the private ticket and export, suppressed pending delivery and removed the review from public display. The other customer and ordered ledger remained unchanged.
- [60 masked captures](../evidence/S-06-privacy/captures.json) inspected locally. Only text and digests entered Git under the [Owner publication boundary](../owner/OWNER_DECISIONS.md). Raw screenshots remain outside the repository.

## TESTS

[Commands and short tails](../evidence/S-06-privacy/README.md) · [Digests](../evidence/S-06-privacy/SHA256SUMS) · [Browser replay workflow](../../.github/workflows/bookey.yml)

| Local execution | Result |
| --- | --- |
| Frozen install, patched production build and typecheck | PASS. 23/23 patch regressions across portal and customer access, private files, galleries, SSR metadata, worker recovery, late replies and identity changes. |
| Lint, typecheck, copy checks and build | PASS. 390 required uses, 41 feedback bindings, 442 draft pairs. |
| Vitest | 88/88, 91.06% measured lines. |
| Disposable PostgreSQL | 1,492/1,492 including RLS and concurrency. [Focused 6/6](../evidence/S-06-privacy/db3.txt) included six unauthorized roles denied and Support visibility 1 → 0 on reassignment. |
| Booking HTTP and Playwright | 50/50 and 38/38. |
| [Customer, notification and privacy HTTP](../evidence/S-06-privacy/finalhttp.txt) | 18/18 including no-store JSON, replay, oversize and administrative denial. |
| Production journeys | [5/5 offline and language](../evidence/S-06-privacy/offline.txt), [1/1 customer with 72 fit/axe checks](../evidence/S-06-privacy/customer.txt), [1/1 privacy with real file digest, keyboard and 60 fit/axe checks](../evidence/S-06-privacy/browser.txt). Zero scoped violations at 360 and 1440 px in both themes across English, Sinhala and Tamil. |
| Evidence and links | 1,572 internal links resolved. All 27 text evidence hashes checked. Privacy 31,550 bytes of 2,000,000. All sprints 11,168,515 bytes. |
| Mobile Lighthouse | Three samples per route. Home 99, search 97. Both CLS 0. |

The full booking HTTP, Playwright and database runs preceded the final customer form key, expiry display and stale agreement feedback adjustments. The final local build passed the targeted customer, notification, privacy and offline checks. The first coverage run fell below 90%. Added guest proof and stale terms tests. The browser replay exposed duplicate choice controls after save. Distinct component keys fixed withdrawal.

### Refund and retry · LKR minor units

| Checkpoint | Original obligation | Remaining | Ledger entries | Pending review |
| --- | ---: | ---: | ---: | ---: |
| Cancellation | 455000 | 455000 | 1 | 1 |
| Partial refund | 455000 | 355000 | 2 | 1 |
| Same operation replayed | 455000 | 355000 | 2 | 1 |
| Settled, failed closure and final retry | 455000 | 0 | 3 | 0 |

## RISKS AND NOT RUN

- The official DPA, Gazette 2498/16 and later index retried on 17 December 2026 all returned proxy 403. Independent legal currency is UNVERIFIED. The [dated parent reading and limited scope](../../docs/PRIVACY.md#review-status-on-17-december-2026) remain secondary evidence. No legal approval or compliance claim.
- Human review NOT RUN for English drafts and Sinhala and Tamil translations. Explanations, some status details and legal bodies remain English. [Assumptions](../../docs/ASSUMPTIONS.md) include limits and manual handling for larger cases.
- NOT RUN on hosted infrastructure, physical phones, production deletion, external providers, backup copies, real League benefits, gateway or release. No spend or public launch. Deidentification leaves restricted audit and accounting records and cannot invalidate an already saved local copy.

## OWNER ACTIONS

Review [exact texts, translations, retention and provider evidence](../../docs/OWNER_TODO.md#wo-09b-release-review) before release. Keep the draft open for independent Tech Lead review.
