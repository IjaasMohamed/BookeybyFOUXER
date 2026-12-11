# Pay-at-venue enablement contract

This is a disabled-by-default application capability, not permission to activate a hosted business. Migration018 enables no business. MockMailbox serves isolated fixtures. Single-recipient Preview delivery requires explicit settings and remains disabled. A protected rehearsal must verify receipt in an authorized inbox before launch. [Guest email preview](GUEST_EMAIL_PREVIEW.md)

## Trusted configuration

The database operator is the only writer of `bookey_private.pay_at_venue_settings`. Each row names one business, an `enabled` boolean (default false), and a non-empty `authorization_ref` pointing to the reviewed activation or disablement decision. No tenant, public, booking gateway, portal or booking-writer role can insert/update/delete this setting. The business identity is immutable.

Every change appends business, enabled state, authorization reference, database session role and timestamp to `bookey_private.pay_at_venue_audit`. Application roles cannot read or write that audit; update/delete are rejected. Retain the audit and the external scoped approval record. Record references rather than secrets or personal contacts.

Hosted activation remains a separate gate: identify the exact project, business, reviewed commit, real delivery configuration, approved financial/cancellation terms, test accounts, rollback and allowed operator actions before requesting that authorization. No such activation was performed for WO03.

## Behavior

| Situation | Behavior |
| --- | --- |
| DEMO booking with trusted DEMO business provenance | Existing synthetic pay-at-venue behavior remains available. |
| Non-demo business, no setting or false | New guest/customer holds and confirmations are rejected, including zero-fee bookings. New offline collections are rejected. |
| Non-demo business, true | Verified holds, confirmation and owner offline collection records are allowed. Currency/amount/fee/notice remain server-derived. |
| Disablement after a booking | Private reads, exact retries, policy-bound moves and cancellation remain available. A held booking cannot newly confirm; cancelled/expired bookings cannot revive. |
| Existing refund obligation while disabled | Authorized owner can record only amounts already returned outside Bookey, bounded by refund due. Idempotency and append-only records remain enforced. |
| Manual walk-in while disabled | Existing authorized manual scheduling remains possible; collection is still blocked by the same mode predicate. |

Calendar responses return separate server-authorized collection and refund capabilities. UI controls follow those capabilities, including refunds after disablement. DEMO labels follow actual booking provenance. The switch never sends a payment or refund: the payment-provider stub always reports `not_processed`.

## Verification

Disposable tests mark synthetic businesses as non-demo and opt them in through the isolated database operator. The same ledger/concurrency/policy scenarios run for DEMO and opted-in non-demo fixtures. HTTP and 360px/1440px browser journeys cover the non-demo guest-to-ticket-to-owner flow and disabled collection/refund behavior. No real business, hosted database, recipient or funds are used.
