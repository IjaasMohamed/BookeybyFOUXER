# WO-05B · Complete venue and resource configuration

**READY · main run48808499620 verified green.** Continue after accepted WO05A PR27 on `sprint/S-04-configuration`; the board records the actual dispatch. This completes the remaining configuration slice of [WO05](V2-WO-05.md), preserving its owner creation/closure flows and the [full product map](../owner/V2_DELIVERY_MAP.md).

## Objective and existing entry points

Extend the existing business portal Venue settings, setup RPCs, media adapter, price rules and sport catalogue. Owners configure their actual venue without fabricated content or storage-level money inputs. Scheduling staff retain only assigned schedule permissions. Keep the operational calendar first.

## Ordered requirements

1. **Venue profile and gallery.** Description, address/area/city, validated latitude/longitude, facilities, house rules, cancellation disclosure and publication prerequisites. Provide an accessible pin/coordinate fallback without requiring an external map to edit an address. Manage photo order/cover/alt text through the existing Storage abstraction; keep registration documents private and never publish their signed URLs as gallery assets. Empty profiles stay empty and unpublished or clearly incomplete. Preserve original DEMO provenance.
2. **All ten sports and understandable units.** Retain sport IDs and existing resources; onboarding must represent the ten activities without forcing every venue into a misleading gaming/futsal category. Support appropriate court/table/pool/lane/console/PC/room/area labels. Resource capacity is an explicit maximum party size for an exclusive reservation; per-player pricing must not silently create shared-capacity inventory. Configure slot/min/max/buffer, listed state, weekly opening ranges, overnight boundaries and maintenance. Existing reservations remain intact after configuration edits.
3. **Exact, understandable pricing.** Replace owner inputs labelled LKR minor units with bounded ordinary LKR decimal amounts converted exactly on the server. Retain existing base/off-peak/peak/weekend/holiday precedence and validity windows. Expose the billing basis explicitly, including per-hour and per-player pricing with an unambiguous time basis. Use two explicit bases: per unit per hour (existing default) and per player per hour. Sum each priced slot's integer minor-unit rate × minutes × the applicable player multiplier, divide by 60 and round half up once for the booking base. Add fixed, snapshotted add-on lines and the configured service fee separately; do not round each slot independently. Reject more than two input decimal places instead of silently truncating. A configured price must tell an owner that duration multiplies it. Never accept client-authored totals, tax or fees. Service charge remains separately configured by FOUXER.
4. **Configured add-ons and deposit preferences.** Owner-managed enabled items, names/descriptions, exact unit prices, bounded quantities and explicit per-booking/per-player basis where supported. Integrate selections into the WO05A create form and private booking details/quote snapshots. Persist component labels/quantities/prices so calendar, ticket and later moves cannot discard them. Deposit preferences are stored/displayed configuration under gateway deferral; no online charge or fictional paid status. Explain unavailable collection modes.
5. **Permissions and continuity.** Owner-only profile/catalog/price/add-on/payment-preference changes; assigned scheduling staff only permitted hours/maintenance operations; restricted/foreign users denied. Staff membership/Manager/Finance/Support governance remains WO06B. Use WO05A's canonical venue/resource lock order when configuration races booking or venue closure. A venue-wide active closure covers newly added resources. Changing prices, hours, capacity or add-ons cannot rewrite held/confirmed snapshots or ledger entries.

## Shared guest and historical-booking contracts

Per-player pricing requires a bounded party size in the common server quote, hold and booking snapshot. Add the minimal guest picker needed to provide that value; never silently assume one player for a new per-player booking. Expose a bounded guest duration/slot choice wherever configured minimum/maximum rules require it, so a resource with more than one required slot is bookable through the guest entry point. Availability must validate the entire requested span with capacity/opening/buffer rules, not only its first free slot. Changes to duration/party/date visibly invalidate incompatible fresh selections without choosing a replacement. Preserve PR25's blank initial time, deliberate available choice and stable pending intent. Full customer names/contact and discovery completion remain WO10A. Existing unit-priced legacy reservations retain their semantics. Pending/recovered requests retain their original complete duration/party/add-on intent and key; do not reconstruct them from changed current configuration. Moves preserve saved players and immutable add-on lines while explicitly quoting any changed destination base.

Snapshot duration and slot-policy information for new bookings. Existing actual start/end span remains authoritative for legacy rows with no historical slot-size snapshot. A later slot-length edit must not reinterpret an older booking's slot count, receipt duration or move selection. Test old/new bookings through configuration edit → ticket/manage → move, including exact money and refund obligations.

## Fixed quote examples (synthetic, not published prices)

| Basis | Inputs | Expected base |
| --- | --- | --- |
| Per unit per hour | LKR 1,200.00; 90 minutes; four players | LKR 1,800.00 |
| Per player per hour | LKR 300.00; 90 minutes; four players | LKR 1,800.00 |
| Once-only rounding | LKR 100.01 per unit/hour; six 10-minute slots | LKR 100.01, not LKR 100.02 |

For a per-player add-on priced LKR 125.50 with quantity two and four players, its immutable line is LKR 1,004.00. With a LKR 1,800.00 base and an explicitly configured synthetic LKR 50.00 service fee, the displayed total is LKR 2,854.00. No tax is invented. If the existing engine requires a revised representation, preserve these arithmetic outcomes and document the migration before implementing.

## Acceptance and required evidence

- Real PostgreSQL: every new relation has RLS, explicit grants and the full affected role/operation matrix. Two tenants plus restricted/scheduling staff. Prove resource reassignment and cross-tenant add-on IDs cannot transfer data or authority.
- Quotes reconcile by hand across duration/player/add-on combinations, peak/weekend/holiday boundaries, decimal rounding, invalid/negative/overflow money and quantity. Existing holds keep price/policy after edits; new claims see new configuration. Moves and cancellations preserve recorded cash and correctly expose bounded refund obligations.
- Inventory: resource/venue configuration races with create/hold/move/closure, minimum/maximum/capacity/buffer boundaries, adjacent and exact-midnight cases, no weakened exclusion constraint. Retired/unlisted items leave history readable.
- HTTP and browser: owner edits profile/resource/hours/price/add-ons, creates a booking with the resulting server quote, views saved details, and confirms restricted staff denial. Exercise every sport's valid unit/capacity configuration. Demonstrate public display only for approved/published fields.
- 360px and desktop, both themes, keyboard/touch/reduced motion, axe, honest loading/error/empty states and exact LKR labels. Capture every new visible configuration screen for actual review in the CI artifacts. Retain a text-only provenance index in `ops/evidence/S-04-configuration/`; do not upload repository image payloads while that publication is unapproved. The combined capture bytes plus index must stay <=2,000,000 bytes. Root must inspect the actual images, not just the index; current required checks and earlier committed-image validation remain unchanged.
- Full final-head CI; report `ops/reports/V2-WO-05B.report.md`; update progress, architecture, quote contract and requirement trace.

## Boundaries

No invented real venue details, taxes, cancellation terms, gateway merchant or provider delivery. Core guest details and full discovery UI remain WO10A, but configuration contracts must be reusable there. Promotions/vouchers remain WO10B. This slice completes WO05 only when both A and B have accepted code and executed evidence.
