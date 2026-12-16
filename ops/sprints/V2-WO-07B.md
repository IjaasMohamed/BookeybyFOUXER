# WO-07B · Verified reviews, Bookey League and scoped customer history

**ACCEPTED.** Submitted `a17dc56922c57cc8e2482f245b3071a27cde296f`, merged `ee0619409e8331d60b771534046eb8c2c8044900`. Both have tree `d121c2b4ab896f1f55e8f348c6c81f33c37cd27b`. [Independent verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/42#issuecomment-7771883203) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49800047294/attempts/2) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49804743053) · [Report](../reports/V2-WO-07B.report.md) · [Parent scope](V2-WO-07.md) · [Owner directive §5.7–5.8](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

A legitimate customer can review a completed visit, see earned League progress, and receive an honest reply from the venue. Venue staff see only customer information required by their own business; FOUXER can moderate and configure the programme. Reuse customer ownership claims, explicit completion, current roles, immutable payment history and the existing public venue projection.

## Verified reviews and moderation

- Require a verified customer relationship to the completed booking. Guest capability holders can explicitly claim the booking through WO-07A first. Held, expired, cancelled, no-show or merely time-ended reservations are ineligible. Staff cannot claim a customer's review authority.
- One review per booking, bounded text and five integer 1–5 scores: staff, equipment, cleanliness, value, location. Explain the overall calculation and aggregate only approved, still-eligible reviews. Empty venues display no invented score or count.
- Enforce eligibility and uniqueness transactionally, including duplicate submissions, concurrent lifecycle corrections and account revocation. Preserve review versions and moderation history. Customer edits create a reviewable revision rather than silently replacing an approved public statement; withdrawn text is removed from the public projection.
- Moderation has explicit pending/approved/rejected/hidden states, actor/time/reason and a least-privilege authorized role. Display pending status to its author; never label a merely submitted review “published.” Publication rechecks current listing visibility and eligibility.
- Only an authorized owner/manager of the review's venue may reply; one current reply with version history and a moderation rule documented in the UI. Restricted staff, foreign tenants and arbitrary platform Support users cannot impersonate the venue. Escape all user text.
- Public review pages reveal an appropriate display name or chosen public alias, never raw email, phone, capability, booking PIN, payment reference or internal moderation notes. Suspended/draft venues remain withdrawn from discovery.

## League accounting and eligibility

- Provide ordered Bronze → Silver → Gold → Platinum → Diamond tiers. FOUXER configures monotonic thresholds and clearly described enabled/disabled perks. No real discount, priority entitlement or commercial promise becomes live merely because a synthetic test fixture exists.
- Use append-only points events tied to a qualifying explicitly completed booking and verified customer. One completion award per booking; concurrent completion/claim/retry cannot award twice. A later eligible claim can award once if the completion is already present.
- Avoid self-booking and farming: exclude venue owners, managers and assigned staff from rewards on their own venue's bookings; exclude DEMO bookings from live totals; require a real, positive-priced completed visit and relevant verified customer relationship. Configure any additional programme limits openly rather than using unexplained hidden scoring.
- Record deterministic reversal events for an invalidated completion, cancellation, no-show correction or full return of the qualifying venue amount. A partial refund does not automatically erase all points; disclose the chosen proportional or retained-award rule before implementation and test exact integer rounding. Refunds of only the platform service fee must not be mistaken for a full venue refund. Total reversal cannot exceed the original award.
- Replayed/out-of-order events reconcile from current authoritative lifecycle/payment state. No negative net reward from duplicate reversal; a reversed booking cannot farm repeated new awards. Preserve historical policy version and the basis of the original award when thresholds or reward settings change.
- Show current tier, points, next-tier threshold/progress, eligible perks and a readable event history. Highest tier has no fictitious next tier. Disabled programme and sparse history have useful states. Level-up announces once without stealing focus; reduced motion remains immediate and static.

The Developer must propose and document the concrete synthetic points policy before publishing implementation; the Tech Lead can choose the technical rule. Real programme thresholds/perks remain configurable and disabled until Owner values are supplied.

### Review fixture

Before publishing code, document the proposed fictional award, ordered thresholds and expected ledger on the PR. Use a retained award for a partial venue refund in this technical fixture. Show the original award, a service-fee-only return, a partial venue return, the final return of the remaining venue amount and a replay. The net after the final return and replay must be zero. Keep the real programme disabled.

## CRM-lite

A business sees a bounded customer list derived solely from its own bookings, with necessary supplied/verified contact distinctions, upcoming/past visit counts and relevant history. Grouping by verified customer identity is allowed; never merge unrelated guests merely by a repeated phone/name. Display unclaimed visits distinctly.

Use the WO-06B access matrix. Scheduling staff get only operational contact access; financial totals require the corresponding permission. No cross-tenant global profile directory or export of another tenant's reviews/points/contact. Support obtains only a specific authorized case view. Minimize exported columns and retain a privacy integration boundary for WO-09B.

## Acceptance and tests

- Real DB/RLS role matrix for reviews/versions/replies/moderation/tiers/points and CRM projections, two customers and two tenants. Direct writes cannot bypass eligibility or immutable history.
- Concurrent review creation, moderation vs cancellation, completion vs claim, repeated awards, partial/full refund and out-of-order reversal, own-venue abuse, zero-price/DEMO exclusions, threshold edits and invalid ordering. Hand-check one complete points ledger and resulting tiers.
- HTTP verifies server-derived eligibility, no client-authoritative points/tier/aggregate, stale revision conflicts, scope tampering, bounded text, no PII in public projections and idempotency after a lost reply.
- Browser: completed booking → review → pending → authorized moderation → public category aggregates; own-venue reply and foreign denial; profile tier/progress/history; reversal; tenant CRM. Include empty and failed states at 360px/desktop, both themes, keyboard/axe/reduced motion.
- New captures `ops/evidence/S-06-reviews-league/` <=2,000,000 bytes. Exact-head full CI, report `ops/reports/V2-WO-07B.report.md`, progress/architecture/trace updated.

No real commercial perks, promotional messages, paid model or gateway activation. Analytics and notifications stay in their scheduled WOs; public counts must nevertheless be correct in this slice.
