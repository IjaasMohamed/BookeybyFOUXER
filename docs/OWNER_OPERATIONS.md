# Owner operations · WO05A

This slice adds timetable-sourced manual bookings and venue-wide owner closures. The initial backend checkpoint is awaiting CI and the user-facing integration is in progress. Slice B retains full profile/gallery/configuration, per-player pricing and add-on catalog work.

## Inventory and closure authority

Manual phone and walk-in channels use the existing manual reservation state `walk_in`; this means desk-sourced reserved inventory, not recorded attendance. Check-in and completion remain separate explicit transitions. Existing hourly rules and customer fee produce the server quote. Players are bounded by saved capacity; there are no fabricated add-on options or per-player charges.

Private booking details retain the supplied name, canonical +94 phone, players, requests, manual channel and actual authenticated creator. Supplied contact is explicitly unverified. Restricted staff and public projections receive no such personal fields.

Owner closure groups are a separate RLS-protected authority. They retain their Colombo interval, creator, reason and resource-ID audit snapshot. The authoritative scope is the venue, so newly added resources are covered. The original reservation exclusions remain intact. Closing keeps confirmed/manual reservations and all recorded money; it cancels overlapping unconfirmed holds with the reason “Venue closed by owner” and a history entry. Reopening targets only the specified group and never revives a cancelled hold or removes independent hours/maintenance/groups.

A preview hashes its relevant resource/configuration, active-closure and affected-reservation/payment set. A changed set requires a new preview. The hash detects staleness; authenticated SQL predicates provide authorization. Operation keys are scoped to the actor, compare a payload hash and recover the committed response. No raw contact is copied into operation audit payloads.

## Lock order

1. Transaction-scoped configuration gate: shared for booking operations; exclusive for configuration writes.
2. Venue gate.
3. Resource advisory gates, canonical UUID order for multiple resources.
4. Reservation rows.

Setup takes its exclusive configuration gate before reading or locking rows. Legacy direct resource/hour/price/venue DML has a BEFORE STATEMENT exclusive gate, so it does not acquire a row lock before waiting on a booking writer. All booking, desk, payment and expiry writers take their venue gate before resource/row locks. No application flow upgrades shared configuration ownership to exclusive.

This intentionally serializes configuration writes across venues. Ordinary writers share the global gate, while each venue's operations serialize briefly to guarantee closure/configuration ordering. All gates release at transaction end and do not rely on a persistent pooled session.

Closing first rejects subsequent claims and confirmations. Confirmation first leaves a valid reservation that a refreshed keep-bookings closure preserves. Closing invalidates an earlier hold; later reopen leaves it cancelled. Current closure state feeds calendar windows/metrics, public slot occupancy and a sanitized public closure projection. Public labels contain neither reasons nor creator/contact data.

## Remaining integration

The primary Add booking and Closed Today controls will sit beside Today. Available-interval entry must select engine-generated starts that fit minimum duration, slot origin and buffer, not an arbitrary free-span boundary. Both themes, 360px/desktop browser journeys, public refresh and final evidence remain pending at this initial checkpoint. External messaging/refund delivery stays unconfigured; no action here sends a message or moves cash.

See the [WO05A report](../ops/reports/V2-WO-05A.report.md) for actual execution results.
