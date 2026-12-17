# WO-10B · Waitlists, recurring/group bookings, promotions and transfer receipts

**READY.** Start from [healthy main](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50075629201) at `80293b454ad3ce9010b32cf5e542c417ea2db08d` after [WO-10A acceptance](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50#issuecomment-7809108216). Branch `sprint/S-07-booking-extras`. [Parent scope](V2-WO-10.md) · [Owner directive §5.5, 5.10](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Finish the requested booking extras through the existing authoritative inventory, immutable quote/payment, verified identity, private Storage and notification contracts. Each new writer must share the same exclusion constraint and canonical lock ordering. Gateway integration remains explicitly deferred; a pledge, receipt or notification is never a payment or reservation by itself.

## One Developer, three connected parts

1. Start in the accepted guest results and venue page. Carry the exact two selected units into the existing quote, review, hold, confirmation and management journey. Reconcile each group item, invitation and offline contribution. A customer must never see two independent successes labeled as an atomic booking.
2. Exercise the same inventory engine through weekly series and waitlists. A cancelled registration, changed preference, suspension or stale notification must not create a reservation. Re-read current rights at delivery and claim.
3. Finish configured offers, private transfer receipt review and the corresponding ledger and privacy paths. Preserve the current pay-at-venue journey with every optional feature disabled. Keep synthetic transfer review separate from gateway activation.

### Evidence for independent review

- Run competing clients with distinct sessions, deterministic barriers and bounded timeouts. Reverse the winning order. Race a single booking against one of two selected units and against the middle occurrence of a weekly series. Check adjacent boundaries with and without a resource buffer. Count remaining rows and release any unused redemption once after a failed or expired claim.
- Verify that a recipient cannot reserve a full time by following an alert. Show waitlist expiration and revocation before delivery and after notification. Use intercepted deliveries and no real inbox.
- In a fixture only, reconcile LKR 100.00 split three ways. Apply a partial offline record, a duplicated acceptance after a lost reply and an audited reversal. Check balances, outstanding shares and fee scope after each step. Race the final limited redemption and two receipt reviewers. Verify the opposite venue and a revoked or reassigned role lose access to the private object.
- Parse actual tickets and receipts. Include app entry points, links to the exact automated cases, intervention points, expected and observed counts, sanitized images and explicit outstanding checks. No reusable invitations, signed URLs or raw documents in logs, captures or public evidence.

## Waitlists

Allow a verified customer or appropriately verified guest to request a bounded venue/resource/time window, with consent/preferences, expiry and an idempotent cancel action. Deduplicate equivalent active requests and keep contact/capability data private.

Define ordering and fair bounded processing. A slot-opening event creates a deduplicated eligible notification; it does not reserve inventory or promise availability. The recipient follows a short-lived scoped link and races the actual booking engine. Cancellation, changed preferences, business suspension and a newly closed/full slot are checked before dispatch and claim. Do not notify real people in tests.

## Recurring weekly reservations

- Offer a bounded series with explicit first/last dates or occurrence count, Colombo local time, resource(s), duration and party size. Preview every occurrence, its server quote/policy and conflicts before confirmation.
- Clearly offer all-or-nothing creation, and only provide partial creation if the user expressly selects and reviews the exact successful/failed occurrences. No silently partial series.
- Acquire canonical configuration/venue/sorted-resource locks and validate all requested intervals before committing the chosen atomic scope. An overlap, closure or changed quote cannot leave an unreported subset booked.
- Persist series identity and immutable occurrence identities/snapshots. An exact retry returns the same result; altered payload with the same key conflicts. Cap series length, total slots/resources and request size on the server.
- Distinguish edit/cancel one occurrence from remaining occurrences/whole series. Preview affected bookings and money; preserve past attendance and immutable collections. Reopening a venue or restoring a cancelled series cannot resurrect expired claims.

## Multi-unit groups and contribution records

Restrict one group transaction to one venue/business unless a separately reviewed multi-merchant model exists. Quote and hold all selected units atomically, with one shared expiry/confirmation outcome and clear component totals. Cross-tenant resource IDs, duplicate units and partial capacity failures must reject safely.

Use a separate cryptographically strong, hashed, scoped and revocable invite capability with expiry. Invites never convey the organizer's booking-management or payment authority. Participants see only necessary group details and their own private contribution state; the organizer receives no unrelated contact/profile data.

Explain each participant's share and whether it is a requested contribution or an actual recorded payment. With the gateway deferred, provide offline records through the existing authorized ledger; never show “online paid” or charge a card. Sum contributor records exactly once into the group balance and preserve reversals/refunds and original attribution.

For equal splits, divide integer minor units and allocate the remainder deterministically with a disclosed stable rule. Split LKR 100.00 among three people as 33.34, 33.33 and 33.33. These shares total exactly LKR 100.00. A partial payment does not automatically fulfil another contributor's share. Total received cannot exceed the accepted collection policy.

Define fee/add-on scope explicitly in the server quote: per group, per resource item, per booking or per player as actually configured. Do not accidentally multiply a single service fee or apply a group-wide add-on twice. Show the exact component breakdown before claim.

## Promotions and vouchers

FOUXER and appropriately authorized owners configure scoped eligibility, valid dates, discount basis, caps, minimum spend and redemption policy. No live discount or commercial amount is invented. Use ordinary LKR input/exact integer arithmetic and bounded percentage basis; totals cannot go below zero.

Evaluate eligibility and final discount only on the server. Reserve limited redemption capacity transactionally with a hold where needed, release it exactly once on expiry/cancellation according to the configured policy, and consume it exactly once on confirmation. Test the last available redemption under concurrency.

Snapshot applied code/offer version and discount components so later edits cannot alter an existing booking. Define stacking, excluded service fees/add-ons, partial cancellation and reversal treatment explicitly. Unsupported combinations are rejected visibly. Protect voucher secrets and avoid enumeration through public validation responses or logs.

## Bank-transfer receipt review

- A customer can submit a receipt only for an authorized eligible booking through the private Storage adapter. Bind the upload to that booking/user and a server-generated object key; never accept an arbitrary object's URL as proof.
- Enforce type, signature, size/count and content-disposition restrictions. Quarantine/reject unsupported or suspicious files, prevent active content execution and sanitize filenames. Do not claim malware scanning occurred unless a real configured scanner produced evidence.
- Keep objects private. Authorized customer/assigned staff receive short-lived scoped access; public and foreign users are denied. Revocation/deletion/retention follows the privacy workflow. Provider/Storage errors cannot mark a receipt uploaded successfully.
- States distinguish submitted, pending review, accepted record, rejected and superseded. A picture or PDF alone never means paid.
- An authorized reviewer confirms the actual received amount/reference, then records it once through the existing ledger using immutable idempotency. Duplicate acceptance, simultaneous reviewers and retries cannot double-collect or exceed the balance. Rejection changes no money; a later correction uses an audited reversal.
- Receipt upload/review never transfers funds, reads a bank account or promises automatic bank verification.

## Required tests and delivery

Run real PostgreSQL races for series/group all-or-nothing creation versus normal holds, owner bookings, closures, expiry, moves, suspension and configuration edits. Cover adjacent buffers, exact midnight, duplicate payloads and failed rollback. Prove exclusion constraints remain effective across every writer and recorded money reconciles under retries/reversals.

RLS/HTTP matrix includes two tenants, organizer/participant/unrelated customer, verified/unverified guest, owner/assigned/restricted staff and platform roles. Test stolen/revoked/expired invite and object IDs, lost responses, concurrent last-promo redemption, bounded abusive inputs and data minimization.

Browser flows cover waitlist→cancel/eligible mock notification; series preview/conflict/commit/occurrence cancel; multi-unit selection→group→invite→offline contribution; promotion quote/limit; private receipt→review→single ledger record. At 360 px and on desktop, check both themes, keyboard navigation, axe and reduced motion. Verify that paid, sent and confirmed states match the underlying records.

Complete WO-10A's multi-unit dependency through the real atomic group path and re-run its guest journey. Report `ops/reports/V2-WO-10B.report.md`, update contracts/trace/progress and provide reviewed captures under `ops/evidence/S-07-booking-extras/` (<=2,000,000 bytes) following current publication authorization. Full final-head CI is required. Actual hosted Storage, workers, external delivery and release remain WO-10C.
