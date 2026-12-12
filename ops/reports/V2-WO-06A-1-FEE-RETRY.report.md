STATE: READY_FOR_REVIEW

# WO-06A-1 follow-up · Venue fee recovery

[PR #33](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/33) · [Application `4725c49b366281f40a0f7cf6698233c0ff9c4828`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/4725c49b366281f40a0f7cf6698233c0ff9c4828) · [Original activation report](V2-WO-06A-1.report.md) · [Redacted evidence](../evidence/S-05-fee-recovery/README.md)

## Done

- Reproduced the [reported failure](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/29#issuecomment-7649285260) on the pre-fix production form with both disposable schemas. Retrying LKR 37.50 after losing the committed reply produced two receipts and one audit.
- The tab restores the original operation, expected fee and amount for the selected administrator, business and venue. The current fee is shown separately. Equivalent LKR input reuses the operation. A different amount starts a fresh edit. Saving the already confirmed fee only reads the venue list.
- Added direct 024 replay tests and production browser cases to the normal workflow. No API, server, SQL, dependency or migration changes.

## Results per synthetic venue

Each run used a new unconfigured venue for each row. The browser intercepted the first write, inspected the database before aborting the reply or request, observed the automatic refresh, reloaded, switched venues and returned to the original fee form. The tests compared the operation identifiers privately. Exact replay retained the original null expectation and returned the full original receipt including its timestamp.

| Admin action | Receipts / audits at interruption | Final receipts / audits | Final fee |
| --- | ---: | ---: | ---: |
| Reply lost after commit, retry after reload | 1 / 1 | 1 / 1 | LKR 37.50 |
| Request interrupted before server, retry after reload | 0 / 0 | 1 / 1 | LKR 37.50 |
| Another signed-in tab sets LKR 55.00 after commit, original tab retries with 37.5 | 1 / 1 | 2 / 2 | LKR 55.00 |
| Intentional zero after lost reply | 1 / 1 | 2 / 2 | LKR 0.00 |
| Another tab sets LKR 55.00 before the interrupted write reaches the server, stale retry rejected with HTTP 409 | 0 / 0 | 1 / 1 | LKR 55.00 |

The original tab displayed the recorded LKR 37.50 alongside the current LKR 55.00 after replay. No payment entries, pay-at-venue settings or mode audits were created. The existing tests retained role and venue isolation, prior booking fee snapshots and the earlier collection.

## Pilot compatibility

The [direct PostgreSQL case](../../tests/db/venue-service-fee.test.mjs) stopped at `20261211002400`. As the scoped portal role it recorded LKR 37.50, replayed at 1 receipt / 1 audit, rejected an altered expectation under the same key, then replayed after the LKR 55.00 edit at 2 receipts / 2 audits. No money moved.

The [production browser cases](../../tests/integration/venue-fee-recovery-browser.test.mjs) ran against 024 at 360 × 900 and current migrations at 1440 × 900. Separately, I built a temporary archive of the pinned pilot `5c3fae28bef1dd4e52a5fb22355e16a26ac7441b` with only these two application files from this candidate, plus the two regression tests.

- [venue-service-fee.tsx](../../src/components/portal/venue-service-fee.tsx) restores and reconciles the pending edit.
- [forms.tsx](../../src/components/portal/forms.tsx) retains the portal error status to distinguish a definitive conflict from an uncertain write.

The isolated pilot build and both 024 tests passed with its existing handler, SQL and locked dependencies. This verifies local compatibility. Protected source and schema parity still require independent review. [Environment and build substitutions](../../docs/ENVIRONMENT.md)

## Tests

| Check | Result |
| --- | --- |
| [Merged base 15b4a34](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48964324210) | 7/7 PASS |
| [Application CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48966729849) | 7/7 PASS, including the new 024/current browser step, mobile Lighthouse and aggregate Bookey CI |
| [Vercel build](https://vercel.com/ijaas-projects/bookey/E5ZeY9JsRWPPJTQcr5ZTeFZgpwkd) | GitHub status success for the application SHA |
| Local lint, typecheck, production build and unit | PASS, 75 unit tests |
| Disposable PostgreSQL 17.12 and production HTTP | 1,251 and 50 passed |
| [Browser and axe](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48966729849/job/150608349798) | Two local recovery tests passed, five scenarios each. Keyboard submission and reduced motion. Zero tagged axe findings on ten captured states. |
| Original local registration → fee → booking → QR | 1 passed with the temporary QR decoder. The first hold kept LKR 37.50, the next used LKR 50.00 and collections stayed at zero. |
| Evidence | Ten masked JPEGs plus index and checksums, 362,999 / 2,000,000 bytes. All sprint evidence totals 3,547,646 bytes. |

The first local axe attempt needed explicit Playwright contexts. The new tests passed after that correction. The initial local portal run lacked the QR decoder. The evidence contains no operation IDs or credentials.

## Risks, gates and Owner actions

Recovery depends on the original tab’s session storage. Closing the tab or clearing storage discards that local intent. Hosted database access, migrations, restore, real Auth, customer mail, venue registration, pilot replacement, customer publication and post-merge main for this change are NOT RUN. The protected pilot remains on the original build per the work order. The separate restore target needs PostgreSQL 17 with pg_cron 1.6.4 and supabase_vault 0.3.2. No such local target or staging URL binding was available at the capability check. Owner approval is still required for real onboarding. No Owner action is needed for this synthetic review.
