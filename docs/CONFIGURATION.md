# Venue configuration and quote contract

WO05B extends the business portal's existing Venue settings and Add booking entry points. The operational calendar remains first. The [work-order report](../ops/reports/V2-WO-05B.report.md) records executed checkpoints and the remaining final-head/visual gate; this contract describes implemented behavior, not hosted activation.

## Authority and publication

| Operation or data | Owner | Assigned scheduling staff | Assigned restricted staff | Public |
| --- | --- | --- | --- | --- |
| Venue profile, resource, rate, add-on, deposit and gallery edits | Own business only | Denied | Denied | Denied |
| Weekly hours and maintenance | Own venue | Assigned venue only | Denied | Denied |
| Private gallery preview | Own venue | Assigned venue | Assigned venue | Denied |
| Enabled public gallery/profile | Published, approved, active hierarchy | Same public projection | Same public projection | Same public projection |
| Registration document | Private authorized owner/admin path | Denied | Denied | Denied |
| Supplied customer/contact and saved components | Own booking | Assigned booking | Redacted | Denied |

Configuration writes take the exclusive transaction-scoped configuration gate, then the venue gate, sorted resource gates and reservation rows where needed. Normal booking operations take the shared configuration gate first. No flow upgrades shared to exclusive ownership. This serializes configuration writes across venues; it is an intentional bounded trade-off. Existing direct-DML configuration grants retain their statement-level gate. Independent-session tests use lock and statement timeouts, verify that the second writer actually waits, and assert both commit orders.

The ten sport IDs remain catalogue-backed. Venue types include sports and mixed; units can be court, table, pool, lane, console, PC, room or area. Capacity is a maximum party size for one exclusive reservation. It does not allow simultaneous partial-capacity claims.

Weekly hours support multiple ranges. An overnight range is stored as its authored-day segment and a next-day continuation marked with the original source day. Editing Tuesday does not erase Monday's continuation. Editing Monday removes its own old segments; overlaps with surviving ranges reject atomically. Exact midnight is valid only with complete opening and price coverage. Changes retain existing reservations; the calendar reports any resulting hours mismatch. Venue-wide closure authority also covers resources created later.

## Exact quote arithmetic

Owner amount fields take ordinary LKR strings with zero, one or two decimal places. The server rejects exponent notation, negative values, excess precision and out-of-range values; it converts digits directly to integer minor units. No client total is accepted. Each rate request must specify per unit per hour or per player per hour. The server rejects a cached minor-unit form that omits the basis, so an old amount cannot become a rate 100 times higher.

For each pricing segment, sum rateMinor × minutes × multiplier. The multiplier is one for unit/hour and the explicit saved party size for player/hour. Divide the total by60 and round half up once for the booking base. Segments split at opening, local rate, validity and midnight boundaries. Existing category precedence is holiday, weekend, peak, off-peak, base, then the newest applicable effective-from instant.

Publishing the same resource, category, effective dates, local window and holiday date updates the scoped rate, including basis. It retires exact duplicate windows instead of allowing random-UUID selection. An overlapping window with equal category/effective-from authority is rejected with an actionable message; the Rate to edit selector restores the existing window for correction. A new effective date applies to later quotes without rewriting a held or confirmed booking.

| Synthetic example | Exact result |
| --- | --- |
| LKR1,200.00/unit/hour ×90minutes, four players | Base LKR1,800.00 |
| LKR300.00/player/hour ×90minutes ×four players | Base LKR1,800.00 |
| LKR100.01/unit/hour ×six10-minute slots | Base LKR100.01 |
| LKR125.50/player add-on ×quantity2 ×four players | Add-on LKR1,004.00 |
| Base1,800 + add-on1,004 + configured fee50 | Total LKR2,854.00 |

Add-on selections contain only catalogue ID and bounded quantity. The database resolves enabled, same-venue items and snapshots name, basis, quantity, player multiplier, unit amount and line total. Client-authored line totals and foreign IDs fail. Retirement or later price/label changes cannot alter saved lines.

`baseMinor + addonsMinor = venueMinor`; `venueMinor + feeMinor = totalMinor`. Receipt, drawer, move preview and payment balance follow that identity exactly once. Tax is not invented. Due now is zero; the full total is due at the venue. Deposit preferences are none, fixed LKR or a bounded percentage. They record a preference only and never create a charge, collection, refund or paid flag.

## Fresh and pending guest intent

Fresh availability evaluates the whole requested duration, current capacity, opening coverage, inventory and trailing buffer. Per-player prices require an explicit party before available times are shown. The initial start is blank. Changing duration, party or date clears the choice without selecting a substitute. Polling announces incompatible timing changes and removes retired fresh add-ons so the customer is not trapped by an invisible selection.

While a submitted request is pending, the page polls public availability using the saved day, duration, party and add-ons. It updates closure notices and keeps the recovery message and original request intact, including when that booking occupies the chosen time. A response from an earlier fresh search is ignored once verification submits an intent.

A submitted intent stores its original key, resource, start, slot count, requested minutes, party, add-on IDs/quantities, proof and phone. Attempt/rejection metadata stays outside the strict HTTP body. Recovery checks a committed original key before today's configuration. A lost-before-write request whose old slots no longer mean the original minutes rejects instead of becoming shorter. An uncommitted legacy public request with unknown original duration also rejects explicitly. Already committed legacy requests remain recoverable; internal compatibility functions are not executable by the public gateway.

Unknown or lost replies never become safely resettable from a negative lookup. Only the matching first attempt's verified terminal rejection, with no earlier unknown write, permits a fresh choice. The earlier PR25 wrong-code/expiry/reissue behavior remains covered. A new guest abandonment fence is not claimed.

## Historical duration, moves and money

New reservations save slot size, buffer, party and policy. Legacy duration comes from the actual UTC span; unknown historical slot size remains null. Known earlier owner party data is copied from the private booking-details row. Unknown guest party is not invented.

A move preserves actual duration, saved party/add-ons, original customer fee/change notice, buffer and append-only cash records. It quotes the destination base under applicable current rules and compares a server-derived revision before committing. The old slot-count compatibility parameter cannot shorten a historical booking after a slot-size edit. A lower new total exposes a bounded offline refund obligation; it does not erase collections or report a real refund. Committed retries return the same operation result after further configuration changes.

## Profile and media boundary

The profile includes supplied description, address/area/city, optional validated coordinate pair, facilities, house rules, cancellation text and deposit preference. Empty fields stay unavailable; an incomplete published legacy profile is clearly labelled. Demo labels come from the venue and business provenance together.

Gallery upload accepts bounded JPEG/PNG/WebP bytes, checks declared MIME against magic bytes, writes an opaque generated ID into the fixed private photo bucket and reads the object back to verify length and SHA256 before registering disabled metadata. A failed or missing upload does not create a gallery item. A later authorization check prevents completing registration after access changes. Cleanup addresses only that request's generated path.

Owners set alt text, order, cover and enabled state. Changing cover updates the previous cover control from the saved server value. Public pages expose opaque asset IDs and alt text only. Public and private image routes resolve the bucket/path/MIME from trusted metadata, verify current scope/visibility before Storage access, and respond private/no-store with no-sniff. They never redirect to a caller URL or use registration-document paths/signed links. Disabling/unpublishing/suspending prevents the next public object fetch.

The intercepted HTTP fixture exercises actual installed Supabase client upload/download calls and exact bytes, including failed/missing upload, read failure, foreign identity and disabled visibility. It is not hosted Storage proof. Magic-byte checks and read-back are not full image decoding/re-encoding, metadata stripping or malware scanning; the separate WO10-C hardening/rehearsal contract remains open.

## Requirement trace and evidence

| Requirement | Implementation and proof |
| --- | --- |
| Profile, sports/units, hours and price corrections | Migrations021/023; portal configuration/settings; real DB role/overnight/price tests and four UI journeys |
| Party, duration, add-ons, exact totals and moves | Migration022; configured-bookings/legacy upgrade tests; HTTP gateway checks; guest/owner/ticket journeys |
| RLS, tenant isolation and concurrent configuration | Exact table/function ownership matrix; scoped RPC tests; existing closure races plus configured catalog/move races |
| Public gallery and private document separation | Opaque gallery resolver; generated-image Storage HTTP fixture; four public/private UI journeys |
| Both widths/themes, keyboard/touch/reduced motion and axe | Configuration browser suite; actual CI captures and independently reviewed text-only provenance index |

Captures stay in CI artifacts/logs for actual review; the repository evidence index contains names, dimensions, bytes, hashes and source/run provenance only. No repository image upload, hosted mutation, real mail or gateway activation is part of this work.
