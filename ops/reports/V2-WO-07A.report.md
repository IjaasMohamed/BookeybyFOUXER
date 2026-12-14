STATE: READY_FOR_REVIEW

# WO-07A · Optional customer account

[Draft PR #40](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667952339) · [Sole Developer acknowledgement](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7667975998)

Scope `e769b008f174cbdac71dd5c4b8b65049bbdfea6f` on [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49078207338) `50a27b86f930acb25c9283b6f4fe2be108efdf1c`. Included the Tech Lead's assignment record `4ab9e4c`. [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/4f7474f0deebd95941ef6ab2fea06334481aafaa) `4f7474f0deebd95941ef6ab2fea06334481aafaa`. Only documentation and evidence follow. Check the [exact submitted head](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40/checks) for CI before independent review.

## Review corrections

[Independent findings on 86cd8b6](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7668498239) · [Previous CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49082961085) · [Targeted PostgreSQL results](../evidence/S-06-customer-account/recovery-db.txt)

1. MockAuth consumed a confirmation and dropped its response. Bookey reports uncertainty. MockCustomerMail recovery now initializes an eligible profile before first login without admitting the recovery session. A new sign-in accepts the replacement password and rejects the old one. Invalid codes, replay, blocked profiles and privileged identities remain denied.
2. An unavailable session check hides the open receipt. Rechecking the same account restores it with the existing operation key. Confirmed logout in another tab clears the workspace.
3. An open checkout with saving selected stops after sign-out or account switching. The hold survives. Explicit guest continuation creates zero claims. Choosing the new account creates one claim for that account.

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
| PostgreSQL | 1,458/1,458 on the corrected full run and 13/13 targeted customer checks. [Focused run](../evidence/S-06-customer-account/database.txt) 419/419 before review including booking access and customer isolation. One winner, stable retry, blocked and deleted account denial, logout race, unchanged guest ticket and financial history. |
| Booking HTTP | 50/50 on the corrected build. The first Actions attempt on 86cd8b6 failed at this step. The log download returned 403. The unchanged step and all seven jobs passed on rerun. The cause remains unconfirmed. |
| [Customer HTTP](../evidence/S-06-customer-account/http.txt) | 7/7. MockAuth and MockCustomerMail confirmation and recovery. Guest MockMailbox. Checked receipt isolation, refund obligation, replay, rate limits, revoked bearer and provider sign-out failure. |
| [Customer Chromium](../evidence/S-06-customer-account/browser.txt) | 1/1 journey, 72/72 focused axe and layout checks at 360px and 1440px, both themes, reduced motion. MockAuth and MockCustomerMail confirmation and recovery, separate guest MockMailbox. Lost reply and reload, two accounts, sign-out across sessions, changed rebook price and unavailable suspended venue. |
| Public Playwright | 38/38 mobile and desktop on the first submission. Separate MockAuth governance browser regression 8/8 on the corrected build including business and platform sign-in. |
| Evidence | 72 masked WebP captures. 77/77 SHA-256 digests and 919 internal links verified. 1,585,402 / 2,000,000 bytes for this work order. All sprint evidence totals 7,425,042 bytes. |

Local test counts refer to the corrected implementation except where indicated. The initial upgrade run failed two financial continuity assertions because a nullable reservation column changed existing records. Separate immutable snapshots preserved the old shape. The expanded registered-hold check rejected revoked access with 503. A generic 403 now reports the denial and direct access to the previous hold function is revoked. Browser reruns corrected a language selector and masked the QR in standalone ticket captures.

## RISKS AND NOT RUN

- Hosted Auth, email templates, real inbox delivery, hosted database changes, protected pilot 024, production and the external gateway were NOT RUN. No spend or customer publication. Local delivery proves the adapter contract only.
- Lighthouse and the entire extended browser job together were NOT RUN locally. Refer to the exact-head CI checks above. Physical printing was NOT RUN.
- Original snapshots begin with 034. Earlier tickets indicate when no snapshot exists. Session expiry requires fresh sign-in. Supplied phones remain unverified. Language and notification settings store preferences only.
- Reviews and League are queued for WO-07B. Notifications await WO-08B. Export and deletion display pending WO-09B without submitting a request or erasing data.

## OWNER ACTIONS

None for software review. Leave the draft open for independent Tech Lead review. Hosted rehearsal, legal approval and release remain separate.
