# PR25 repair · Explicit guest time choice and preserved recovery

**ACTIVE corrective order · 11 December 2026.** Work on existing PR25 and branch `review/bookey-explicit-start-choice`; do not create a duplicate implementation PR. The Owner explicitly prioritized this repair before resuming the complete product queue.

## Verified baseline

Before editing, root verified PR head `3215b7e3bb6887fcb7d782d84c4993a47ef9b068` and main `d9558bb507a7b6b905019adf9b4744c1368c7fa6`. Main [run48793575352](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793575352) passed all seven checks. PR [run48793663322](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48793663322) failed lint/build at `src/app/reserve/guest-hold.tsx:108`: the JSX fragment opened around the time selector remains unclosed. Browser/Lighthouse skipped and the aggregate correctly failed.

Vercel independently reports ERROR for deployment `dpl_EUDhfQWTGRsLGMnXTJXZ975GVWUb` at the same SHA; its build log contains the same parse failure. Recheck both branch heads immediately before publishing. If another contributor fixed the issue, inspect that change first and preserve it.

## Required repair and behavior

1. Compare the complete GuestHold structure with main and repair the JSX nesting. Preserve PR26 date handling, availability/status polling, closure notices and stale-slot behavior. Do not fix only the reported token while discarding those features.
2. Search results leave start time empty. Require a deliberate available-time choice before requesting or verifying an email code. Use neutral customer email instructions rather than test-mailbox copy. Keep pay-at-venue and the deferred gateway boundary.
3. Persist the chosen non-first time into the actual booking; do not silently change it to the first free time. Clear an unclaimed selection when polling finds it newly unavailable and prevent verification until the guest deliberately chooses again.
4. Preserve booking recovery across reloads and lost responses. A pending submitted claim has its own stable key/proof/original intent; its own reserved slot becoming unavailable must not erase recovery or create a second booking.
5. Update every existing guest-flow fixture that now needs an explicit choice, including the owner closure journey. Preserve all existing closure, money, QR and focus assertions.

## Verification and reporting

Use disposable PostgreSQL and synthetic mailbox fixtures only; do not send real mail from CI. At 360px and desktop verify: initially empty selection; verification unavailable before choosing; a non-first choice persisted; a newly unavailable unclaimed slot cleared; date/closure handling; lost-response/reload recovery; issued QR independently decoded and checked into the same booking after reload. Keep venue isolation and recorded-money behavior intact.

Run lint, strict typecheck and production build, then verify every required GitHub job on the exact final candidate, including browser and Lighthouse. Inspect actual logs; failed, skipped or blocked tests are not passes. The aggregate/check configuration, branch protection and cache warning are not repair targets.

Inspect the new Vercel preview separately, including exact source SHA, build status and observed build logs. A successful preview build does not establish hosted Auth, guest email, booking or venue isolation. Existing server bindings remain absent at the read-only checkpoint.

Update `docs/PROGRESS.md` and report `ops/reports/PR25-REPAIR.report.md` with the fix SHA, actual runs/counts, preview status, NOT RUN items and next blocker. Use actual evidence; do not claim screenshots were committed or visually inspected if they were not. Preserve existing evidence and the separately deferred WO05A image-publication decision.

Developer does not merge. Tech Lead may merge the exact reviewed candidate only under existing authority, with all required checks green and preview verified; recheck main/head first. Then verify main and resume the queued source/testing closeout and WO05B. No live data changes or customer launch based on fixture evidence. Before ready-to-sell status, the protected hosted rehearsal must prove owner onboarding, real guest email delivery, booking/QR check-in and venue isolation.
