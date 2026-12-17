STATE: READY_FOR_REVIEW

# WO-08A · Analytics and grounded insights

[Draft #44](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772464551) · [Sole receipt](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772517299) · [Proposed metrics](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772544306) · [Tech Lead agreement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44#issuecomment-7772600934)

Verified canonical origin, clean checkout, scope `cbb4ef8ee6aa2be41b6cb3ee5d1e6b41e239e12a`, [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49804743053) `ee0619409e8331d60b771534046eb8c2c8044900` and no competing claim or implementation. Fast-forwarded the assignment record `8fbecc05d0973db02bddabed6448d8c0de1c5994` before code. [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/2e35c46f21f203345fa7f63fff92ca873589ab10) `2e35c46f21f203345fa7f63fff92ca873589ab10`. Only evidence and documentation follow. Review the [exact submitted head and CI artifacts](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/44/checks) before acceptance. PR #43 remains separate.

## DONE

- Reconciled owner range comparisons with calendar windows, snapshots, recorded money, channels and scoped customer visits. Added hourly occupancy, daily figures and the existing subscription statement link.
- Connected Super Admin global and business selection to current commitments, actual activity, recorded cohort revocations, invoice collections and supplied coordinates. Finance has invoice aggregates only.
- Added fresh authorized CSV and paginated PDF downloads, embedded fonts and formula guards. [Metric dictionary and requirement trace](../../docs/ANALYTICS.md)
- Added thresholded venue/sport insights and local owner observations. The optional inference path accepts only a bounded choice from tests.
- Added [migration 036](../../supabase/migrations/20261216003600_analytics.sql), [CI steps](../../.github/workflows/bookey.yml) and [original captures and downloads](../evidence/S-06-analytics/README.md).

## TESTS

Local production build, disposable PostgreSQL 17.12, synthetic service fixtures. [Environment](../../docs/ENVIRONMENT.md)

| Check | Result |
| --- | --- |
| Build, typecheck, lint | PASS all three. Vitest 81/81 in 17 files including simulated timeout, malformed output, invalid commands, budget and scope isolation. |
| [PostgreSQL](../evidence/S-06-analytics/database.txt) | 6/6 focused, [full run](../evidence/S-06-analytics/suite.txt) 1,474/1,474. Populated upgrade, direct denial, cross-tenant scopes, 1,100 venues, deferred assignment, repeated revocation, void and full/partial returns. |
| Calendar | 4 distinct bookings, 360 / 3,120 minutes = 11.54%. Booked 1,020,000, collected 30,000, returned 20,000, net 10,000 LKR minor units. One new customer with two visits, one returning from another resource and two unclaimed visits. |
| [Production HTTP](../evidence/S-06-analytics/http.txt) | 5/5. 350,000 issued, 300,000 net, 50,000 outstanding and 85.71%. Both Finance exports denied after Support reassignment. Three approved reviewers → pending revision → insufficient → reapproved → restored → source unavailable. Unicode and pagination parsed from PDF. |
| [Production browser](../evidence/S-06-analytics/browser.txt) | 1/1. 44 region checks across both themes and widths with keyboard, axe, readable labels, viewport fit and reduced motion. Three CSV/PDF pairs matched visible values. |
| Regression | Booking HTTP 50/50, WO-07B HTTP/browser 5/5 including 60 region checks, Playwright E2E 38/38. |
| Evidence | 56/56 digests. 1,118 internal Markdown links resolved. 1,585,393 / 2,000,000 bytes here. 10,243,332 bytes across all sprints. |

Resolved during local verification. Fixed SQL date aliases and an invalid fixture assignment date. Corrected PDF option types and the simulated feature shape. The first journey used a label selector that included option text. Switched to the accessible combobox name. After visual inspection, replaced narrow mobile comparison columns with labeled pairs and added width checks.

## RISKS AND NOT RUN

The opening-hours denominator uses current configuration. Missing opening histories cannot establish churn. Business status, commitments and unpaid balances are observations at refresh. Coordinates can overlap. The default suggestion path is deterministic. The app initiates no transfer.

Hosted environments, pilot 024, real communications, paid inference, live benefits, gateway and publication were NOT RUN. Local Lighthouse was NOT RUN. The exact-head workflow, including mobile Lighthouse, must pass independently. No merge by the Developer.

## OWNER ACTIONS

None for software review. Keep live integration and release gates in place.
