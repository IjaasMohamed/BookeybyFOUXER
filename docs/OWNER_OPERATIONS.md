# Owner operations · WO05A

This slice adds timetable-sourced manual bookings, private supplied customer details and venue-wide owner closures through the business calendar. The [configuration contract](CONFIGURATION.md) extends slice B with profile/gallery/configuration, explicit hourly/player pricing and saved add-on lines. The report distinguishes the executed application checks, reviewed capture metadata and final closeout gate.

## Inventory and closure authority

Manual phone and walk-in channels use the existing manual reservation state `walk_in`; this means desk-sourced reserved inventory, not recorded attendance. Check-in and completion remain separate explicit transitions. Configured unit/player hourly rules, selected enabled add-ons and the customer fee produce the server quote. Players are bounded by saved capacity; catalogue labels, quantities, basis and prices are resolved by the database and snapshotted.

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

## Calendar entry points

Primary Add booking and Closed Today controls sit beside Today. Available-interval entry uses engine-generated starts that fit minimum duration, slot origin and buffer; the same accessible form is available from the primary button. Dark/light journeys at 360px and 1440px exercise these controls, public refresh and failure recovery. External messaging/refund delivery stays unconfigured; no action here sends a message or moves cash.

See the [WO05A report](../ops/reports/V2-WO-05A.report.md) for actual execution results.

## Inherited-function audit

Migration020's replacements were compared with their latest definitions through019. The first checkpoint incorrectly copied the older inventory provenance and manual replay/closure behavior. CI exposed the non-demo opt-in bypass; the correction restored007's conjunction of resource/venue/business demo provenance, active-business check before manual replay and unpriced manual-block branch. The corrected backend and subsequent complete application runs passed the retained payment-mode tests and dedicated manual compatibility regressions. This finding is resolved; its execution history remains in the report.

| Replaced function | Latest predecessor |
| --- | --- |
| `bookey_private.insert_inventory` | `20261207000700_booking_limits.sql` |
| `bookey_private.claim_inventory` | `20261207000600_booking_access.sql` |
| `bookey_private.quote` | `20261211001900_calendar_views.sql` |
| `bookey_private.create_hold` | `20261207000500_booking_lifecycle.sql` |
| `public.bookey_manual` | `20261207000700_booking_limits.sql` |
| `bookey_private.manage_booking` | `20261211001900_calendar_views.sql` |
| `bookey_ops.desk` | `20261211001900_calendar_views.sql` |
| `bookey_ops.record_payment` | `20261211001800_pay_at_venue_mode.sql` |
| `bookey_ops.setup` | `20261208001500_sport_discovery.sql` |
| `bookey_private.release_stale` | `20261207000500_booking_lifecycle.sql` |
| `bookey_private.expire_holds` | `20261207000500_booking_lifecycle.sql` |
| `bookey_private.resource_windows` | `20261211001900_calendar_views.sql` |
| `bookey_private.day_metrics` | `20261211001900_calendar_views.sql` |
| `bookey_ops.calendar` | `20261211001900_calendar_views.sql` |
| `bookey_ops.booking_detail` | `20261211001900_calendar_views.sql` |
| `public.bookey_occupancy` | `20261208001200_venue_setup.sql` |
| `bookey_private.receipt` | `20261211001700_ticket_payments.sql` |
| `bookey_private.record_reservation_history` | `20261211001900_calendar_views.sql` |

The other intentional changes are the documented lock gates, expiry batching, authoritative closure projection, supplied details and cancellation-reason history. Completion, fee policy, payment enablement and exact-midnight coverage are retained.

## Quoted price and current authorization

The owner quote returns a server-derived revision of the full displayed quote. Creation recomputes that quote under the configuration/venue/resource gates and rejects a changed revision; the revision is a comparison value, never an authoritative price. A previously committed operation returns its original response before quoting again, so later price changes do not break lost-response recovery. Browser storage is actor/venue scoped and keeps the operation UUID, a payload fingerprint and retryability flag; raw private details are not persisted there. A negative lookup does not cancel an in-flight request. All retries keep the original UUID until a committed result is recovered; key-reuse conflicts retain recovery. Definitive validation/quote errors permit edited details on that same UUID, so either delayed request can win once without duplicate bookings or closure groups.

Every owner creation/close/reopen entry acquires the venue gate, then locks the business row for share and checks current ownership or scheduling assignment. A request waiting behind another writer must therefore observe a committed suspension before changing anything. Configuration still precedes venue and rows; no app path upgrades shared configuration access to exclusive. Dialogs close natively before React removes them and restore focus after the commit, with Today as the fallback for a removed reservation trigger.

## Primary actions and browser verification

Closed Today opens the initial preview directly. Full-day and From now changes refresh it automatically; chosen-time edits debounce for 300ms. Confirmation is always explicit, and a stale revision still requires a fresh preview. Held guest bookings use an authorized status check every eight seconds. Unchanged responses preserve the existing countdown and focus; a venue-cancelled response removes confirmation and explains that reopening cannot restore that hold.

The new browser suite covers dark/light at 360px and 1440px, including server quote changes, a delayed original POST after an early negative recovery lookup, a lost closure response after commit, supplied details, actual offline collection, closure/reopen public refresh and focus after cancellation. Executed results and capture provenance are recorded in the report and its metadata-only evidence index. All 32 original captures were independently inspected; image publication remains deferred under the documented storage exception. A source change still requires its own final-head gate.

## Resolving an unrecorded request

After reload, raw personal fields are intentionally unavailable from browser storage. If an original write never reached the server and a quote/preview has changed, **Stop pending request** calls a private server fence under the same venue and actor/operation locks. A committed winner is returned unchanged. Otherwise the operation gets an immutable abandoned result; booking, close and reopen all reject that UUID permanently. Browser storage is cleared only after this fence or a completed result is verified. Lost fence responses can be recovered through the existing lookup. Only then may the user review fresh details under a new UUID. This prevents a delayed original from creating an extra booking or closure group.

Late browser response handlers compare the current stored UUID before completion, and both UUID/fingerprint before an error update. A stopped request cannot be resurrected, and a newer request cannot be erased by an older response. Resolution disables competing write controls; focused deferred-response tests exercise these finalizers alongside the database and browser fence races.
