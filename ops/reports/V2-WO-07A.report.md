STATE: READY_FOR_REVIEW

# WO-07A · Optional customer account

[Draft PR #40](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667952339) · [Sole Developer acknowledgement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667975998)

Scope `e769b008f174cbdac71dd5c4b8b65049bbdfea6f` on [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49078207338) `50a27b86f930acb25c9283b6f4fe2be108efdf1c`. Included the Tech Lead's assignment record `4ab9e4c`. [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b186018e7b0a8136dd23b67fc2ef9aea9eb340cc) `b186018e7b0a8136dd23b67fc2ef9aea9eb340cc`. Only documentation, configuration guidance and evidence follow. Check the [exact submitted head](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40/checks) for CI before independent review.

## DONE

- Connected public navigation and tickets to optional verified sign-up, sign-in, recovery and session controls. Guests retain independent booking access.
- Added [migration 034](../../supabase/migrations/20261213003400_customer_accounts.sql) with five private RLS tables, current session checks, immutable claims, original quote snapshots and no direct runtime table grants.
- Reused the guest ticket proof for explicit claims and opt-in confirmation. A retry after an interrupted success uses the original operation. A second account cannot take the booking.
- Added filtered history, policy-based management, printable and downloadable receipts, current-price rebooking, favourites, profile preferences and session security.
- Added [CI coverage](../../.github/workflows/bookey.yml), [requirement trace and integration boundaries](../../docs/CUSTOMER_ACCOUNT.md) and [masked captures](../evidence/S-06-customer-account/README.md).

## TESTS

Local production build, synthetic data, disposable PostgreSQL 17.12. [Environment](../../docs/ENVIRONMENT.md) · [CI checks and artifacts](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40/checks)

| Check | Actual local result |
| --- | --- |
| Lint, typecheck, production build | PASS all three. Vitest 76/76 across 16 files. |
| PostgreSQL | 1,458/1,458 on the final full run. [Focused run](../evidence/S-06-customer-account/database.txt) 419/419 including booking access and customer isolation. One winner, stable retry, blocked and deleted account denial, logout race, unchanged guest ticket and financial history. |
| Booking HTTP | 50/50 including existing guest and portal paths. |
| [Customer HTTP](../evidence/S-06-customer-account/http.txt) | 6/6. MockAuth and MockCustomerMail confirmation and recovery. Guest MockMailbox. Checked receipt isolation, refund obligation, replay, rate limits, revoked bearer and provider sign-out failure. |
| [Customer Chromium](../evidence/S-06-customer-account/browser.txt) | 1/1 journey, 60/60 focused axe and layout checks at 360px and 1440px, both themes, reduced motion. MockAuth and MockCustomerMail confirmation and recovery, separate guest MockMailbox. Lost reply and reload, two accounts, sign-out across sessions, changed rebook price and unavailable suspended venue. |
| Public Playwright | 38/38 mobile and desktop. Separate MockAuth governance browser regression 8/8 including business and platform sign-in. |
| Evidence | 60 masked WebP captures. 64/64 SHA-256 digests and 903 internal links verified. 1,339,389 / 2,000,000 bytes for this work order. All sprint evidence totals 7,179,029 bytes. |

The initial upgrade run failed two financial continuity assertions because a nullable reservation column changed existing records. Separate immutable snapshots preserved the old shape. The expanded registered-hold check rejected revoked access with 503. A generic 403 now reports the denial and direct access to the previous hold function is revoked. Browser reruns corrected a language selector and masked the QR in standalone ticket captures.

## RISKS AND NOT RUN

- Hosted Auth, email templates, real inbox delivery, hosted database changes, protected pilot 024, production and the external gateway were NOT RUN. No spend or customer publication. Local delivery proves the adapter contract only.
- Lighthouse and the entire extended browser job together were NOT RUN locally. Refer to the exact-head CI checks above. Physical printing was NOT RUN.
- Original snapshots begin with 034. Earlier tickets indicate when no snapshot exists. Session expiry requires fresh sign-in. Supplied phones remain unverified. Language and notification settings store preferences only.
- Reviews and League are queued for WO-07B. Notifications await WO-08B. Export and deletion display pending WO-09B without submitting a request or erasing data.

## OWNER ACTIONS

None for software review. Leave the draft open for independent Tech Lead review. Hosted rehearsal, legal approval and release remain separate.
