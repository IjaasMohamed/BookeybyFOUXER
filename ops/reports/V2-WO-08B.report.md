STATE: READY_FOR_REVIEW

# WO-08B · Notifications, assigned support and publishing

[Draft #45](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45) · [Handoff](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7795423625) · [Sole receipt](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7795499112) · [Scope](../sprints/V2-WO-08B.md)

Verified canonical fetch and push URLs, clean checkout, [green main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49975553413) `87bd1e8be6630aa67cfcc503390079b4b17dc006`, assigned branch `faf47b0a2bd93b933fd34f8297fc13cac1b08b00` and no separate claim. Fast-forwarded the Tech Lead record to `e68e58d56bfa4673df2b982b5025275e74ea95c0`. [Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/1b5450283e401be6038cf04ca96868a9f6c8abe7) `1b5450283e401be6038cf04ca96868a9f6c8abe7`. Only documentation and evidence follow. Verify [current-head CI and artifacts](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45/checks) before acceptance.

## DONE

- [Migration 037](../../supabase/migrations/20261217003700_notifications.sql) commits scoped events with bookings, closures, invoices, lifecycle, consent and timed announcement decisions. Existing migration versions and booking records preserved.
- [Worker](../../scripts/notification-worker.mjs) fences concurrent claims and rechecks authorization at dispatch. Default external routes off. Dead-letter retry audited. Unknown acknowledgement blocks unsafe resend.
- [Centres](../../src/components/messages.tsx) provide filters, scoped unread state, private detail access and observed failure metadata. Ticket sharing requires a deliberate composer action.
- Reused the assigned queue and customer claims. Staff notes remain private. The open case clears after reassignment and both old operations fail.
- Extended the existing control room with announcement windows and audited DEMO spotlight revisions. [Journey trace, limits and runbook](../../docs/NOTIFICATIONS.md) · [Architecture](../../docs/ARCHITECTURE.md)

## TESTS

Local [environment](../../docs/ENVIRONMENT.md) with disposable PostgreSQL 17.12 and production Next.js. Evidence files contain up to 20 trailing output lines per run.

| Check | Result |
| --- | --- |
| Build, lint, typecheck | PASS all three. Vitest 81/81 in 17 files. |
| [Focused PostgreSQL](../evidence/S-06-notifications/database.txt) | 9/9. Booking clock 1–7 January 2030 UTC. 15 events, 92 copies, 28 claim attempts. Rollback 0 events. Replay of confirmation and claim 2 events including reminder, 16 copies across two recipients. |
| Dispatch | Two workers, one winner. Lost acknowledgement with MockKeyed 2 attempts, same key, 1 effect. MockOnce 1 attempt, 1 effect, unknown, 0 resends. Consent withdrawal 0 effects. Disabled customer and removed assignment suppressed. Recovered old reminder suppressed after move and cancellation. |
| [Full database](../evidence/S-06-notifications/suite.txt) | 1,483/1,483 including RLS, concurrency, invoice grace timing, suspension and reinstatement. |
| [HTTP and browser](../evidence/S-06-notifications/web.txt) | 6/6. No-store, recipient and tenant denial, unsafe input rejection, private replies, role loss, failed SMS mock, booking and paid-in-part invoice detail, stale revisions, warmed listing withdrawal and announcement expiry. Zero external requests or sensitive console/URL matches in the browser journey. |
| Regression | [Booking HTTP](../evidence/S-06-notifications/booking.txt) 50/50. [Playwright](../evidence/S-06-notifications/e2e.txt) 38/38. [Earlier customer, role and control browser regression](../evidence/S-06-notifications/regression.txt) 8/8. |
| [Screens and replay](../evidence/S-06-notifications/README.md) | 32 region captures, 360px and 1440px, light and dark, reduced motion and keyboard. Zero focused axe violations. 39/39 digests. 1,207 internal Markdown links resolved. 506,337 / 2,000,000 bytes here and 10,749,669 bytes across sprints. |

During verification, corrected lint warnings, account hydration timing, label selectors and the private ticket denial expectation (404). Isolated the leased reminder to the intended booking. Reinstatement now includes enabled owners before membership unblocks. An unpaid balance can still require a reminder when automatic suspension is disarmed.

## RISKS AND NOT RUN

No external delivery guarantee. The provider simulation retains keys in memory across worker crashes in one harness. No real receipt exists. The health view reports observed worker ticks and the latest 25 open issues. Unclaimed guests keep their private tickets. [Defaults](../../docs/ASSUMPTIONS.md) cover lead time, windows and approved image scope.

Local Lighthouse and the remaining legacy browser suites were NOT RUN locally. They remain in [required CI](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45/checks). Hosted workers, protected rehearsal, Auth, Storage, Broadcast, provider delivery, legal consent, operational monitoring, real venues, League benefits, gateway, spend and public release were NOT RUN.

## OWNER ACTIONS

None for software review. Keep live integrations and publication gated.
