STATE: READY_FOR_REVIEW

# WO-06A · Owner notice and subscription reconciliation

[PR #34](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34) · [Application `31531c43a2470deb84c6059a8a18bc03ff059e92`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/31531c43a2470deb84c6059a8a18bc03ff059e92) · [Submitted head checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/34/checks) · [Work order](../sprints/V2-WO-06A-CLOSEOUT.md)

## Done

- Owners see the overdue portion of their selected business's statement before expanding it. The notice lists the affected month and due date. It uses the configured support links and the existing authorized statement read.
- Payment and valid void cleared only the corresponding notice on refresh. Manual past-due contact remained visible. Staff had no subscription panel or ledger notice. Both owners received HTTP 403 for the other business's statement.
- Both businesses stayed active during grace. The public API returned free inventory and PostgreSQL accepted a new hold. The original LKR 100 venue receipt was unchanged. No schema, role, suspension, collection or pricing change.

## Accepted sources

Each linked run passed seven jobs. The submitted columns include documentation where it followed implementation. The [invoice review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31#issuecomment-7648553256) and [settlement review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7650309631) retain the A4 proofs. The linked reports cover date boundaries, role denials, retries and [the corrected reversal](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32#issuecomment-7649767819).

| Evidence and PR | Application run | Submitted run | Merged main run |
| --- | --- | --- | --- |
| [Activation](V2-WO-06A-1.report.md) [#29](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29) | [`3f51b30c0c5d3eb55458a363386aff2a0c5c7166`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48877991949) | Same as application | [`5c3fae28bef1dd4e52a5fb22355e16a26ac7441b`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48880375004) |
| [Invoices](V2-WO-06A-2.report.md) [#31](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/31) | [`ed8938975de9198a71a558d67caf9e52fd31ff5c`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48950862014) | [`cb0539a45f39b84483a290268bff4c444fc9761f`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48952129144) | [`97be160fb640857b71b9c1b660eb67e0d6f83ed0`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48956099832) |
| [Settlement](V2-WO-06A-3.report.md) [#32](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/32) | [`e2637121446574e14c23899007264c44da4ff8f5`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48960467719) | [`1989675de7204cb721f441b37e8f69b6ae896d49`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48961947875) | [`15b4a3462e7c9e7c8fcced0fa36fa93a17d42eb4`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48964324210) |
| [Fee retry](V2-WO-06A-1-FEE-RETRY.report.md) [#33](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33) | [`4725c49b366281f40a0f7cf6698233c0ff9c4828`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48966729849) | [`ee5064f2c61b57d196b612128560a46a8d973ef8`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48968246140) | [`a020d9e8e6eff6a8cd638398a54db3368f8aa424`](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48977949911) |

## Two synthetic statements

All values are LKR. Each Colombo period begins on the first and ends before the first of the next month. The [fixture](../../tests/db/accounting-fixture.mjs) issues both months in advance. Due dates follow issuance, with seven days for December and fourteen for January. The disposable billing clock moves to the day after December's due date, inside three days of grace. January is still current.

The [database test](../../tests/db/accounting-closeout.test.mjs) independently sums immutable quantity × unit price and checks every invoice, linked reversal, history and tenant total. Closing = opening + issued − gross payments + reversals − void. Each January opening carries December's closing balance.

| Business | Period | Opening | Issued | Gross payments | Reversals | Void | Closing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | Dec 2030 | 0 | 3,500 | 3,500 | 500 | 0 | 500 |
| North | Jan 2031 | 500 | 4,000 | 1,000 | 200 | 0 | 3,700 |
| South | Dec 2030 | 0 | 2,100 | 900 | 900 | 0 | 2,100 |
| South | Jan 2031 | 2,100 | 2,400 | 1,500 | 100 | 0 | 3,100 |

North's December payments were 1,000 and 2,500. The 500 reversal references the second. The owner saw 500 overdue. South saw 2,100 overdue. After North paid another 500, South still showed 2,100. South's full reversal made the December void valid.

| After clearing | Period | Opening | Issued | Gross payments | Reversals | Void | Closing |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| North | Dec 2030 | 0 | 3,500 | 4,000 | 500 | 0 | 0 |
| North | Jan 2031 | 0 | 4,000 | 1,000 | 200 | 0 | 3,200 |
| South | Dec 2030 | 0 | 2,100 | 900 | 900 | 2,100 | 0 |
| South | Jan 2031 | 0 | 2,400 | 1,500 | 100 | 0 | 1,000 |

Net external payments total 4,300 for North and 1,400 for South. The remaining 3,200 and 1,000 are current balances. Subscription totals exclude venue collections, customer fees and commissions. No money moved.

## Tests and evidence

Local production build on Node 24.22.3 and pnpm 11.25.0, disposable PostgreSQL 17.12, MockAuth and Chromium 156.0.8078.79. The [four notice captures](../evidence/S-05-accounting-closeout/README.md) mask contact values. The [browser test](../../tests/integration/accounting-closeout-browser.test.mjs) checks the four configured destinations privately.

| Check | Result |
| --- | --- |
| Lint, typecheck, production build | PASS |
| Vitest / PostgreSQL / booking HTTP | 75 / 1,252 / 50 passed, zero failures |
| Owner notice | 1 passed. Keyboard, reduced motion, no horizontal overflow, zero focused axe violations across 360 × 800 and 1440 × 1000 in light and dark |
| Subscription browser | 5 passed including four A4 journeys and plan recovery |
| Activation and portal | 1 passed, including decoded ticket and matching check-in with the existing local zbarimg 0.23.93 |
| Evidence | Four SHA-256 checks passed. Repository check passed with 511 internal links and 70,438 / 2,000,000 bytes for this closeout. |

The first receipt assertion compared the PostgreSQL bigint string to a number. The corrected check compares the exact string. A parallel activation run toggled settings before the saved resource rendered. The test now waits for the schedule to exist before checking visibility. Both reruns passed. The PR checks above track the reporting head. Tech Lead review requires all seven jobs there.

## Risks, NOT RUN and Owner actions

The notice refreshes on workspace entry, statement opening and explicit refresh. A page left open without a read can show the previous balance. No polling or enforcement change. Finance, Support and governance remain in WO-06B.

The [synthetic restore qualification](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33#issuecomment-7652183146) covered PostgreSQL 17.12, pg_cron 1.6.4 and Vault 0.3.2. The Tech Lead owns protected deployment parity and the separate private source backup/restore. Recovery of existing Vault ciphertext requires the original key. The protected 024 pilot excludes accounting migrations 025 and 026.

**NOT RUN** for this closeout — hosted access or migrations, remote runtime and administrator bootstrap, live Auth, Storage, Broadcast, scheduler, real onboarding, mail, physical QR scan, real settlement or publication. The [hosted gates](../owner/V2_HOSTED_EXECUTION_PLAN.md) still require authorized runtime bindings, verified sender, restricted key, controlled inbox and private receipt proof, then a physical scan matched to the reloaded booking. No Owner action for synthetic review. Release and spend remain subject to separate approval.
