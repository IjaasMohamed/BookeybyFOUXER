# Architecture

### Running foundation

The English landing page at `/` is prerendered. Its GET form opens `/search?destination=Colombo&sport=futsal`. City matching ignores case and surrounding spaces. Sport matching uses the catalogue ID. Omitted filters list all eligible units, including unassigned units when sport is omitted. The results render on the server and work without JavaScript. The form announces pending submissions when hydrated. Original Bookey artwork, both themes and the shared [company configuration](../src/config/company.ts) serve the public pages.

### Owner-configured sports and guest discovery

The [forward migration](../supabase/migrations/20261208001500_sport_discovery.sql) adds a read-only RLS catalogue and a nullable foreign key on resources. Existing futsal courts inherit Futsal. Legacy gaming units keep a null assignment. The venue editor saves the sport and inventory fields in the same owner-scoped transaction. Omitting the sport preserves it for earlier callers, and choosing “Sport not specified” clears it. Tests compare the [form options](../src/data/sports.json) with the database catalogue.

Guest search uses the existing restricted booking gateway or the public Supabase RPC with a publishable key. Both use the same database projection. Each request checks listing, publication, business approval and active status. Returned fields are resource ID, unit name, venue name, city, sport ID/label and demo provenance. No persistent result cache sits between a listing change and the next search. [Server query](../src/lib/discovery-server.ts)

The explicit `source=demo` path filters the [fictional venue fixture](../src/data/venues.json) without provider bindings. A live service failure shows an unavailable state. Tests compare the synthetic units with the guest projection after a populated upgrade. Seeded rates and formats appear only in the demonstration.

The [Phase 0 audit](../ops/owner/V2_PHASE_0.md) records twelve hosted migrations, eighteen RLS tables, two private buckets, scheduled expiry and Owner confirmation of the access-token hook. After review, inspect actual hosted history before applying `20261208001500` to the existing project. Hosted real token issuance/refresh, role-specific Storage and private Broadcast delivery remain outstanding.

### PostgreSQL boundary

| Relation | Identity and invariant |
| --- | --- |
| `businesses` | Approval is pending, approved or suspended. Only an explicitly registered platform admin can change it through the API. |
| `business_members` | One owner/staff role per Auth identity and business, enforced by a foreign key. Supabase supplies the verified user UUID through `auth.uid()`. |
| `venues` | A venue belongs to one business. Public visibility requires both publication and business approval. |
| `staff_venues` | Composite foreign keys require a staff membership and venue in the same business. Each assignment has its own scheduling permission. |
| `resources` | Courts, PCs, console stations and rooms have a stable ID and listing flag. |
| `opening_hours`, `price_rules` | Each row references one resource, venue and business together. Recurring weekday hours use Asia/Colombo wall time. Effective price instants use `timestamptz` and amounts use integer LKR minor units. |
| `platform_admins` | Trusted provisioning owns the explicit allowlist. API roles have no write grant. |

Every application relation enables RLS. Guests and customers can read the active, approved, published hierarchy. Staff get private reads only inside assigned venues and change hours only when granted. Owners manage their venues, resources, hours and prices. The Super Admin can approve/suspend businesses, manage membership and oversee inventory. Fixed-search-path predicates in a private schema read membership without recursive policies. Column grants prevent moving established inventory between tenants. A new public table fails CI until it enables RLS and joins the test matrix.

### Booking inventory and HTTP contract

One reservation occupies all its consecutive slots in a half-open UTC range. Transaction-scoped gates order writers: shared configuration access, venue, sorted resource UUIDs, then reservation rows. Configuration writes take the exclusive configuration gate before rows; they serialize across venues. The GiST exclusion constraint also rejects overlaps between held, confirmed, walk-in and closure rows. A single transaction changes the range on a move, preserving the previous booking if validation or the constraint fails. Foreign keys retain referenced inventory. [Inventory](../supabase/migrations/20261207000400_booking_inventory.sql) · [Lifecycle](../supabase/migrations/20261207000500_booking_lifecycle.sql)

The database derives the end from venue slot length, checks each slot against Asia/Colombo opening hours and the effective published price rule, rounds the total venue amount once and adds one configured service fee. Holds expire at ten minutes or the start time, whichever comes first. A minute job expires up to 500 rows per invocation. New claims also release stale holds immediately. Confirmed bookings retain their price, change deadline and allocation on suspension. Confirmation uses pay-at-venue: due now is zero, and the configured venue amount plus customer fee is due at the venue. Non-demo businesses require an explicit operator-owned, default-off pay-at-venue setting; no migration enables a business. Real delivery and scoped hosted activation remain gated.

| Endpoint | Request | Response |
| --- | --- | --- |
| `POST /api/bookings` · hold | JSON `action=hold`, resource UUID, ISO start with offset, positive slot count and canonical +94 phone. An optional Supabase access token goes in the Authorization bearer header. | 201 with booking ID, UTC range, expiry, change deadline, separate LKR minor-unit amounts and an opaque manage token. |
| Same endpoint · confirm / cancel / move | Action, booking ID and the manage token in the Authorization bearer header. A move also supplies the resource, start and slot count in the same venue. | 200 with the resulting booking. Retrying an applied operation returns the current state. |
| `GET /api/availability?resource=UUID&date=YYYY-MM-DD` | A resource and a Colombo calendar date. | Ordered slots with free/held/booked/blocked/closed occupancy plus sanitized owner-closure intervals. An unpublished or inactive resource yields no public data. |

Send a fresh random UUIDv4 in the `Idempotency-Key` header for each intended mutation and reuse it for retries. Treat the key and manage token as secrets. The implemented private manage link carries the credential in its fragment, copies it into tab session storage, then clears the fragment. Mutations send it in the request header; the stable ticket QR contains only the booking reference. Booking responses use `no-store`. The API returns 400 for invalid input, 401 for missing credentials, 403 for policy or challenge denial, 404 for an unknown booking/credential pair, 409 for conflicts or key reuse, 410 for expired holds, 422 for a non-bookable interval and 429 for throttling. Transient backend failures return 503. [HTTP handlers](../src/lib/booking/http.ts)

The server connects to the existing Bookey database with a dedicated login granted `bookey_gateway` and sets that role inside each transaction. The gateway executes named functions. Their NOLOGIN owner writes under RLS. Guests can query occupancy. Customers can read their own history. Active owners and assigned staff can read scoped history; scheduling staff, owners and admins can record walk-ins and closures. [Database permissions](../supabase/migrations/20261207000600_booking_access.sql)

Private Broadcast sends only a resource UUID to an authorized venue channel. The slot picker refreshes the public projection every eight seconds; held bookings use an authorized ticket-status refresh at the same interval without resetting an unchanged countdown or focus. Supabase Auth verifies an optional customer JWT using the installed SDK’s `getUser`. Guest mutation credentials and rate subjects are hashed server-side. Turnstile stays off until configured; verification requires the booking action and supports an idempotent provider retry. [Access and limits](../supabase/migrations/20261207000700_booking_limits.sql) · [Server verification](../src/lib/booking/security.ts)

### Guest verification and quote

The database-backed search links each eligible unit to its Colombo slot picker. The guest sends an email address and phone to `POST /api/guest-code`; the response sets an HttpOnly SameSite session cookie and returns a challenge ID. The [provider](../src/lib/guest/verification.ts) generates a cryptographically random six-digit code. MockMailbox delivers it only to a private test mailbox for synthetic addresses on disposable loopback databases. An optional transport supports one configured recipient only in an explicitly selected Vercel Preview; mixed, incomplete and Production settings fail closed. It remains disabled/unconfigured. The [preview contract](GUEST_EMAIL_PREVIEW.md) retains separate protected-hosted authorization and provider-revocation requirements. Adapter/route tests use synthetic credentials and intercept external HTTP; they do not establish real received-inbox proof.

A guest hold requires the challenge ID, code, cookie and matching phone. The database locks the challenge, commits failed guesses, limits it to five attempts in five minutes and throttles resend per email for one minute. The server also rate-limits the requesting IP. Successful verification and slot allocation commit together. Replay can retrieve only the original request’s hold and deadline. The tab keeps its retry parameters in session storage. A fresh search leaves time unselected and requires a deliberate available choice before requesting or entering a code. Polling clears an unavailable unclaimed selection. Once submitted, the original request identity is retained independently of changing availability; a negative recovery lookup alone cannot safely release it. Only a matching known terminal rejection with no earlier unknown write permits reselection/reissue. The code stays out of URLs, browser storage, responses and evidence. No customer account is created. [Migration](../supabase/migrations/20261208001600_guest_verification.sql)

The quote uses the booking’s LKR minor-unit price and fee snapshots. Due now is zero; both the venue amount and service fee are due at the venue. Demo labels derive from server provenance. Fixture tax is zero and live tax/cancellation terms still require the scoped activation decision. Owners append records of money received or returned outside Bookey; the provider stub never reports a payment or refund as processed. The [payment contract](PAY_AT_VENUE.md) defines trusted enablement, disablement, retries and preserved obligations.

For an isolated review, run `pnpm build` and `node scripts/guest-hold-preview.mjs`. Open its loopback URL, choose a future Monday, request a code with an `.invalid` email and read the latest file in the printed private mailbox directory. Stop the process to dispose of the database and mailbox.

### Operational calendar and private drawer

The venue selector opens directly onto Today, Month, Day, Week and List. Month/date summaries, resource windows and drawer records come from authenticated portal RPCs. The drawer requires the current tenant/venue assignment on every read and action; a booking reference grants no access. Scheduling staff and owners receive scheduling actions, while payment references and collection/refund controls stay owner-only. Restricted assigned staff have read access without those fields or actions. Owner-created reservations expose supplied name/contact, players, channel and actual creator only to authorized schedulers. Contact is explicitly unverified. Older/guest details without durable provenance, add-ons and League remain explicitly unavailable.

The calendar refreshes through authenticated four-second polling. A Supabase Realtime client subscription, reconnect/resubscribe behavior and cross-tenant delivery proof remain WO10-C work; polling does not establish that requirement.

The [calendar contract](CALENDAR.md) defines current-hours capacity, Colombo midnight clipping, distinct month IDs, booked-value attribution and recorded-cash dates. The [forward migration](../supabase/migrations/20261211001900_calendar_views.sql) unions overlapping opening hours, preserves existing reservations beneath closed-hour overlays and reports bookings outside current hours instead of clamping occupancy. Quotes accept an exact 24:00 endpoint only when both the preceding day's hours and pricing cover it.

Attendance is separate from reserved inventory and recorded money. Only an explicit authorized completion from recorded check-in sets completed actor/time. Repeated completion is harmless; completed visits cannot regain cancellation, movement, check-in or no-show transitions. A private append-only history records future changes; historical creation times are left unknown. Neither elapsed time nor completion creates League credit.

### Owner booking and venue-wide closure

The [owner operations contract](OWNER_OPERATIONS.md) and [forward migration020](../supabase/migrations/20261211002000_owner_operations.sql) add primary Add booking / Closed Today controls beside Today. Selecting an available interval opens the same creation form, with server-generated start options that respect opening origin, minimum duration and buffers. The server recalculates price and compares its revision at confirmation; client amounts are never accepted. Existing manual inventory semantics are preserved for phone/walk-in channels without inventing arrival.

Private booking details retain supplied customer fields and actual creator. They are absent from public projections and restricted-staff responses. The browser keeps an actor/venue-scoped operation UUID and payload fingerprint, with no raw supplied details. A negative lookup never cancels an in-flight write; errors and retries retain that UUID. The committed response remains recoverable after later price changes. An explicit server fence resolves requests lost before writing: it returns an existing winner or stores an immutable abandoned result that rejects all delayed booking/close/reopen attempts. A fresh UUID is allowed only after verified resolution. Late response finalizers compare the current stored UUID and fingerprint before changing retry state.

Venue-wide owner closures are distinct private RLS groups, so they can coexist with preserved confirmed/manual reservations without weakening the reservation exclusion constraint. Authority comes from venue and interval, including future-added resources; a resource snapshot is audit information. The same gated predicate covers quotes, claims, confirmation, manual creation and moves. Closing invalidates overlapping held claims with an audit reason; reopening one group never revives them or removes maintenance/other closures.

Preview fingerprints cover affected reservations, configuration, closure groups and recorded payments. Full-day/from-now changes automatically load a preview; chosen-time edits debounce. An explicit confirmation rejects stale previews. Owner requests recheck active authorization under the venue gate and a business share lock. Existing bookings and money remain unchanged unless an authorized user separately cancels or moves them. No message, charge or refund is sent by closing.

### Pending integrations

Private tickets and customer booking management are implemented, including lost-success recovery and policy-bound cancellation/rescheduling. Issued business accounts, suspension checks, local Auth/Storage mocks and portal operations are also implemented. Real guest delivery, trusted ingress, hosted Auth issuance/refresh, Storage and private Broadcast proof remain outstanding. Messaging and receipt delivery in the drawer are explicitly not configured.

Subscriptions/invoicing, customer details and later product slices follow the [delivery map](../ops/owner/V2_DELIVERY_MAP.md). Pay-at-venue remains the current model; a later gateway requires separate provider/callback verification. Only verified server/database transitions may confirm a reservation or append a financial record. PR CI uses disposable PostgreSQL and synthetic data. Hosted activation and customer release retain separate approval gates.
