STATE: READY_FOR_REVIEW

# WO-10B · Booking extras and private transfer review

[Draft #51](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/51) · [Scope](../sprints/V2-WO-10B.md) · [Dispatch](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/51#issuecomment-7809892060) · [Sole ownership](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/51#issuecomment-7809931185)

Verified both canonical remotes, healthy main `80293b4` and clean scope `b84b0c8`. Fast-forwarded to the Tech Lead acknowledgment `c843640` before implementation. [Database 26744c3](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/26744c3) · [Tested application 12fbf394c46730d1883458421d6b91a10590d2f0](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/12fbf394c46730d1883458421d6b91a10590d2f0) · [Tested source including HTTP selector bb6436a4b0efb6f922f93585f5666a44c4c618a1](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/bb6436a4b0efb6f922f93585f5666a44c4c618a1).

## DONE

- Connected WO-10A results and venue pages to named pairs, one guest proof, shared ten-minute hold, agreement, confirmation, individual tickets and private management.
- Added atomic weekly plans, one/remaining/all change previews and a consented mock opening inbox with revocable, expiring access.
- Bound invitations to verified recipients. Reconciled equal shares, actual contributions, returns and audited corrections in the existing ledger.
- Added venue-scoped vouchers and immutable discount snapshots. Serialized the last redemption with the hold.
- Added private PNG intake, current-session attachment checks, review, replay and access revocation on reviewed deletion.

## TESTS

| Local check | Observed result |
| --- | --- |
| Production build, typecheck, lint, copy | PASS · 427 required uses, 41 feedback bindings, 483 draft pairs |
| pnpm test | PASS · 88/88 |
| pnpm test:db | PASS · 1,512/1,512, including 20 new cases, no skips |
| pnpm test:booking-http | PASS · 50/50 |
| pnpm e2e | PASS · 38/38 |
| Discovery browsers | PASS · 7 original and 4 new. The new states passed 28 axe and fit checks, light and dark at 360 and 1440 px. Both group QR codes decoded. |
| Discovery HTTP | PASS · 4/4 on rerun. Combined discovery initially passed 13/15. Both cancellation checks selected /reserve/plan instead of /reserve. Narrowed the test selector only and reran that file and scoped lint. |
| [Final-head workflow](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/51/checks) | Required before acceptance. Check the exact documentation head on the draft. |

Earlier failures exposed migration counts, fixture reset dependencies, a row cast, an ambiguous desk query and test targeting. Corrected and reran the affected checks. [Observed outcomes and intervention points](../evidence/S-07-booking-extras/README.md) · [Output tails](../evidence/S-07-booking-extras/checks.txt) · [28 masked capture hashes](../evidence/S-07-booking-extras/captures.txt) · [Contract](../../docs/BOOKING_EXTRAS.md).

Evidence validation passed with 1,678 links, 9,912 / 2,000,000 bytes here and 11,205,762 bytes across sprints. Per the [publication decision](../DECISIONS.md), the repository holds text metadata. The seven-day browser-report artifact carries masked captures. No raw proofs, invitation keys or signed URLs are committed.

## RISKS AND NOT RUN

- Local only. Hosted project, real Storage cleanup, worker delivery, malware scanning, gateway, live benefits, external sends and release verification NOT RUN. No customer publication. Hosted verification belongs to WO-10C.
- [A-041–043](../../docs/ASSUMPTIONS.md) bound plan size, first-unit fee and add-on attribution, expiry, voucher eligibility and supported file types. No partial creation. The demo inbox requires a poll. Reviewed deletion revokes access without asserting physical object destruction.
- Preserve current commercial terms. Draft English copy needs human language review. Automated accessibility checks cover only exercised states.

## OWNER ACTIONS

None for synthetic review. Keep publication, providers, commercial terms, production retention and live release gated. Leave the PR in draft for independent Tech Lead review.
