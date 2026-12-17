# WO-10B independent review

[Contract and routes](../../../docs/BOOKING_EXTRAS.md) · [Local output tails](checks.txt) · [Reviewed capture index](captures.txt) · [Draft checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/51/checks)

Production Next server on loopback, disposable PostgreSQL 17.12, mock Auth, private Storage and email. No real contacts, documents or hosted project. Use Node 24, pnpm 11 and zbarimg on PATH. Run `pnpm build`, `pnpm test:db` and `node --test --test-concurrency=1 tests/integration/discovery-*.test.mjs`. Set BOOKEY_DISCOVERY_CAPTURE to a private directory for screenshots. The browser-report CI artifact holds masked images under discovery/extras. Public evidence is text only under the [publication decision](../../DECISIONS.md).

## Intervention and observation

| Exercise | Expected | Observed |
| --- | --- | --- |
| [Second unit and middle week](../../../tests/db/booking-extras.test.mjs#L84) | Hold one transaction open, verify the opposite backend is waiting on a lock, commit and reverse | Normal first retained 1 row, no plan. Plan first retained 2 units or 3 weeks, no single claim. Failed challenges stayed unused. |
| [Other writers](../../../tests/db/booking-extras.test.mjs#L251) | Block a six-item request behind each writer | Owner and move left 1 active reservation each. Closure, suspension and fee edit left 0 plan items. Expiry left 6 expired and 6 newly held. |
| [Local dates](../../../tests/db/booking-extras.test.mjs#L286) | Test midnight, adjacency, closure and reopening | Two local midnight starts. Adjacent accepted with zero buffer, blocked with 30 minutes, free at its end. Closing the first week released all 6 pending items. Reopening restored 0. |
| [Split](../../../tests/db/booking-extras.test.mjs#L34) | LKR 100.00 across three shares | 33.34 + 33.33 + 33.33. Fee 50.00 + 0.00. Repeating 12.34 kept one record. Overpay refused. Correction returned net to zero. After cancellation only the original contributing seat could record the return. |
| [Invites](../../../tests/db/booking-extras.test.mjs#L207) | Verify recipient and current login | Strangers, unentered sessions, revoked and expired keys, and recovery sessions denied. Only venue, start and one share returned. |
| [Waitlist](../../../tests/db/booking-extras.test.mjs#L116) | Cancel before delivery, withdraw after, fill again, expire | 3 of 4 delivered. No automatic hold. Wrong session, withdrawal, full slot and expired link refused. [Suspension and stale claim](../../../tests/db/booking-extras.test.mjs#L308) left 0 active. |
| [Last voucher](../../../tests/db/booking-extras.test.mjs#L143) | One remaining use across two resources | 1 winner. Snapshot 6,300 minor units after capped discount and unchanged fee. Expiry and cancellation released 2 distinct claims exactly once. |
| [Two reviewers](../../../tests/db/booking-extras.test.mjs#L164) | Overlap accept requests on one pending file | 1 acceptance, 1 conflict, retry returned the same entry, correction net zero. Rejection collected zero. Reassignment denied access. [Privacy](../../../tests/db/privacy.test.mjs#L91) rolled back a failed closure and revoked proof on completion. |
| [Customer entry](../../../tests/integration/discovery-extras.test.mjs#L58) | Pick B + A, drop the hold response after commit, reload, recover and confirm | 2 items, both QR codes decoded to receipt IDs. A different verified account viewed its own LKR 10.55 contribution and lost access on revocation. |
| [Proof](../../../tests/integration/discovery-extras.test.mjs#L154) | Corrupt PNG, missing upload, duplicate submission, wrong venue, lost acceptance response | Invalid and missing files failed. One stored reference on retry. Guest and owner downloaded matching bytes. Public and foreign access refused. Retry after acceptance left 1 collection, then 1 correction. |
| [Weekly and opening](../../../tests/integration/discovery-extras.test.mjs#L244) | Occupy week 2, release and retry. Separately cancel a notified request. | Conflict blocked checkout. 3 tickets became 2 then 1 after reviewed cancellations. No waitlist reservation. |

The seven new customer states use keyboard navigation, reduced motion, both themes at 360 and 1440 px, horizontal fit and axe WCAG A/AA tags through 2.2 AA. Scans cover the rendered states only. No external scanner, delivery or payment service participated.
