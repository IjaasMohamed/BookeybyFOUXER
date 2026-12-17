# Atomic booking plans · WO-10B

## Journeys and authority

| Owner scope | Entry point | Server contract | Tests |
| --- | --- | --- | --- |
| §5.5, §5.10 group | [Search results](../src/components/discover.tsx) or [venue](../src/components/games.tsx) → Book together | [Plan API](../src/app/api/plans/route.ts) | [Discovery and split](../tests/integration/discovery-extras.test.mjs) |
| §5.10 weekly and waitlist | Weekly, split or voucher / Join waitlist → [plan](../src/app/reserve/plan/plan.tsx) | [Migration 045](../supabase/migrations/20261217004500_booking_extras.sql) | [Races](../tests/db/booking-extras.test.mjs) |
| §5.10 offers and offline records | Venue voucher in owner setup or platform venue review. Booking drawer → Contributions and transfer review | [Portal](../src/lib/portal/extras.ts) | [Browser](../tests/integration/discovery-extras.test.mjs) |
| §5.5 proof | Ticket → [private transfer receipt](../src/components/transfers.tsx) | [Attachment proxy](../src/app/api/receipts/route.ts) | [Privacy rollback](../tests/db/privacy.test.mjs) |

## Inventory and money

- Keep single-unit checkout available. For plans choose one venue, one or two distinct units, one to four weekly dates in Asia/Colombo and up to 96 slots across all items. No partial creation. Preview all lines, including conflicts. A changed revision or failed item rolls back the transaction. Each item keeps its own booking ID, terms, QR, policy and overlap protection.
- Verify the organizer's guest email. Hold the first item with the existing guest limits. Siblings share its ten-minute deadline. The same operation and proof recover a lost response. Preserve the management key in this tab or a private fragment. The invitation uses a different key. Only the invited verified account can retrieve its own share. Refresh rechecks membership and session.
- Players apply per unit. Charge the configured fee and selected add-ons once per week on the first chosen unit. Split current totals in integer minor units. Give leftover cents to ascending share numbers. A pledge changes no balance. Record actual contributions per booking and seat. Check both limits. Refunds require an actual recorded return against that seat. An audited correction offsets a mistaken entry. Neither moves funds.
- Preview a move or cancellation for one week, the remaining weeks or all future weeks. Revalidate the preview before applying. The original quote is retained. Past visits and ledger entries remain intact. Cancellation clears unpaid charges and leaves any collection due for offline refund.
- One versioned code per venue and code digest. Apply fixed minor units or basis points to eligible base only, subject to a minimum and cap. Validate at claim. Exclude fees and extras. Reserve one use during hold, consume on confirmation, release once on expiry or full cancellation. No stacking, series, multi-unit discounts or voucher moves. A ledger correction leaves the redemption unchanged.

## Waitlist and proof

The consented demo inbox covers one interval. Expire at 30 days or ten minutes before play, whichever comes first. A release queues up to 50 candidates. A poll processes 20 per resource, least recently checked first, then creation time and ID. Recheck eligibility before showing the opening. The same session can review it for up to ten minutes. A new verified claim with matching selection and contact hashes still competes for inventory. A notification grants no priority.

Accept up to three 2 MiB static RGB/RGBA PNG submissions per eligible booking. Check dimensions, chunks, CRC, decompression and read-back digest. Return a fixed attachment name and no-store headers. Only the credential holder, linked active customer or current venue owner/scheduling staff may read. Only the owner may review and record receipt money. A new submission supersedes an open proof. Rejection records no money. Reviewed deletion revokes access transactionally. Hosted object cleanup, external notifications, malware scanning and gateway payments remain unverified or disabled.
