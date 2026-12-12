STATE: READY_FOR_REVIEW

# WO-06A · Owner notice and subscription reconciliation

[PR #34](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34) · [Application `35862789cba1ee1e15a304fc419873ca5cad7b2b`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/35862789cba1ee1e15a304fc419873ca5cad7b2b) · [Submitted head checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34/checks) · [Work order](../sprints/V2-WO-06A-CLOSEOUT.md)

## Done

- Owners see the overdue portion of their selected business's statement before expanding it. The notice lists the affected month and due date. It uses the configured support links and the existing authorized statement read.
- [Review corrections](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34#issuecomment-7652681184) keep the LKR 500 amount, December period and 2 January due date visible alongside a manual flag. One set of support links remains. Payment clears the ledger notice and preserves the manual message. A valid void independently clears South's ledger notice.
- Two synthetic HTTP 503 responses exercised an initial collapsed read and a refresh after success. Both exposed a visible alert and keyboard retry, removed any previous balance and recovered the LKR 500 notice through a new authenticated read.
- Staff had no subscription panel or ledger notice. Both owners received HTTP 403 for the other business's statement.
- Both businesses stayed active during the grace check before the separate manual override. The public API returned free inventory and PostgreSQL accepted a new hold. The original LKR 100 venue receipt was unchanged. No schema, role, suspension, collection or pricing change.

## Accepted sources

Each linked run passed seven jobs. The submitted columns include documentation where it followed implementation. The [invoice review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31#issuecomment-7648553256) and [settlement review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7650309631) retain the A4 proofs. The linked reports cover date boundaries, role denials, retries and [the corrected reversal](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7649767819).

| Evidence and PR | Application run | Submitted run | Merged main run |
| --- | --- | --- | --- |
| [Activation](V2-WO-06A-1.report.md) [#29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29) | [`3f51b30c0c5d3eb55458a363386aff2a0c5c7166`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48877991949) | Same as application | [`5c3fae28bef1dd4e52a5fb22355e16a26ac7441b`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48880375004) |
| [Invoices](V2-WO-06A-2.report.md) [#31](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31) | [`ed8938975de9198a71a558d67caf9e52fd31ff5c`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48950862014) | [`cb0539a45f39b84483a290268bff4c444fc9761f`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48952129144) | [`97be160fb640857b71b9c1b660eb67e0d6f83ed0`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48956099832) |
| [Settlement](V2-WO-06A-3.report.md) [#32](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32) | [`e2637121446574e14c23899007264c44da4ff8f5`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48960467719) | [`1989675de7204cb721f441b37e8f69b6ae896d49`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48961947875) | [`15b4a3462e7c9e7c8fcced0fa36fa93a17d42eb4`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48964324210) |
| [Fee retry](V2-WO-06A-1-FEE-RETRY.report.md) [#33](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33) | [`4725c49b366281f40a0f7cf6698233c0ff9c4828`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48966729849) | [`ee5064f2c61b57d196b612128560a46a8d973ef8`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48968246140) | [`a020d9e8e6eff6a8cd638398a54db3368f8aa424`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48977949911) |

## Two synthetic statements

All amounts are LKR. The [disposable fixture](../../tests/db/accounting-fixture.mjs) controls Colombo issue time, posting time and billing day in its own database. It substitutes only the timestamp expression in the installed issue function. Production migrations and invoice terms are unchanged.

Both businesses were assigned on 1 December 2030 and invoiced on 26 December. The December payments and corrections occurred on 27–30 December. On 31 December both owners read their own statements through the database and, in the browser fixture, the authenticated portal API. Each had one invoice. Five ledger entries existed across both businesses. These observations preceded both January revisions and invoices.

January invoices were issued on 1 January 2031, with payments and reversals on 2 January. The 3 January read falls after the December due date of 2 January, inside grace through 5 January. January invoices are due on 15 January.

The [database test](../../tests/db/accounting-closeout.test.mjs) sums immutable quantity × unit price and checks each history, reversal, invoice and tenant total. January starts with each measured December closing balance. Closing = opening + issued − gross payments + reversals − void.

| Business | Period | Opening | Issued | Gross payments | Reversals | Void | Closing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | Dec 2030 | 0 | 3,500 | 3,500 | 500 | 0 | 500 |
| North | Jan 2031 | 500 | 4,000 | 1,000 | 200 | 0 | 3,700 |
| South | Dec 2030 | 0 | 2,100 | 900 | 900 | 0 | 2,100 |
| South | Jan 2031 | 2,100 | 2,400 | 1,500 | 100 | 0 | 3,100 |

North's December payments were 1,000 and 2,500. The 500 reversal references the second. The owner saw 500 overdue. South saw 2,100 overdue. After North paid another 500, South still showed 2,100. South's full reversal made the December void valid.

The next rows include the **3 January** clearing entries against December. December's measured closing stays fixed. North's January gross includes the 500 payment. South's January activity includes the 2,100 void.

| Business | Through | Opening | Issued | Gross payments | Reversals | Void | Closing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | 3 Jan 2031 | 500 | 4,000 | 1,500 | 200 | 0 | 3,200 |
| South | 3 Jan 2031 | 2,100 | 2,400 | 1,500 | 100 | 2,100 | 1,000 |

Net external payments total 4,300 for North and 1,400 for South. The remaining 3,200 and 1,000 are current balances. Subscription totals exclude venue collections, customer fees and commissions. No money moved.

## Tests and evidence

Local production build on Node 24.22.3 and pnpm 11.25.0, disposable PostgreSQL 17.12, MockAuth and Chromium 156.0.8078.79. The [four notice captures](../evidence/S-05-accounting-closeout/README.md) mask contact values. The [browser test](../../tests/integration/accounting-closeout-browser.test.mjs) checks the four configured destinations privately.

| Check | Result |
| --- | --- |
| Lint, typecheck, production build | PASS |
| Vitest / PostgreSQL / booking HTTP | 75 / 1,252 / 50 passed, zero failures |
| Owner notice | 1 passed. Keyboard, reduced motion, no horizontal overflow, zero focused axe violations for the initial failure at 360 px and the recovered notice across 360 × 800 and 1440 × 1000 in light and dark |
| Subscription browser | 5 passed including four A4 journeys and plan recovery |
| Activation and portal | 1 passed, including decoded ticket and matching check-in with the existing local zbarimg 0.23.93 |
| Evidence | Four SHA-256 checks passed. Repository check passed with 511 internal links and 69,911 / 2,000,000 bytes for this closeout. |

The first submission corrected a bigint assertion and a venue setup timing failure. The passing activation test waits for the saved schedule before toggling settings. Its QR proof is carried forward from [the first run](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48980701190). The PR checks above track the reporting head. Tech Lead review requires all seven jobs there.

## Risks, NOT RUN and Owner actions

The notice refreshes on workspace entry, statement opening and explicit refresh. A page left open without a read can show the previous balance. No polling or enforcement change. Finance, Support and governance remain in WO-06B.

The [synthetic restore qualification](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33#issuecomment-7652183146) covered PostgreSQL 17.12, pg_cron 1.6.4 and Vault 0.3.2. The Tech Lead owns protected deployment parity and the separate private source backup/restore. Recovery of existing Vault ciphertext requires the original key. The protected 024 pilot excludes accounting migrations 025 and 026.

**NOT RUN** for this closeout — hosted access or migrations, remote runtime and administrator bootstrap, live Auth, Storage, Broadcast, scheduler, real onboarding, mail, physical QR scan, real settlement or publication. The [hosted gates](../owner/V2_HOSTED_EXECUTION_PLAN.md) still require authorized runtime bindings, verified sender, restricted key, controlled inbox and private receipt proof, then a physical scan matched to the reloaded booking. No Owner action for synthetic review. Release and spend remain subject to separate approval.
