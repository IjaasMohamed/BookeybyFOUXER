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

One reservation occupies all its consecutive slots in a half-open UTC range. A resource lock orders concurrent writers. The GiST exclusion constraint also rejects overlaps between held, confirmed, walk-in and closure rows. A single transaction changes the range on a move, preserving the previous booking if validation or the constraint fails. Foreign keys retain referenced inventory. [Inventory](../supabase/migrations/20261207000400_booking_inventory.sql) · [Lifecycle](../supabase/migrations/20261207000500_booking_lifecycle.sql)

The database derives the end from venue slot length, checks each slot against Asia/Colombo opening hours and the effective published price rule, rounds the total venue amount once and adds one configured service fee. Holds expire at ten minutes or the start time, whichever comes first. A minute job expires up to 500 rows per invocation. New claims also release stale holds immediately. Confirmed bookings retain their price, change deadline and allocation on suspension. Paid production confirmation awaits the verified payment adapter.

| Endpoint | Request | Response |
| --- | --- | --- |
| `POST /api/bookings` · hold | JSON `action=hold`, resource UUID, ISO start with offset, positive slot count and canonical +94 phone. An optional Supabase access token goes in the Authorization bearer header. | 201 with booking ID, UTC range, expiry, change deadline, separate LKR minor-unit amounts and an opaque manage token. |
| Same endpoint · confirm / cancel / move | Action, booking ID and the manage token in the Authorization bearer header. A move also supplies the resource, start and slot count in the same venue. | 200 with the resulting booking. Retrying an applied operation returns the current state. |
| `GET /api/availability?resource=UUID&date=YYYY-MM-DD` | A resource and a Colombo calendar date. | Ordered slot start, end and occupancy (free, held, booked or blocked). An unpublished or inactive resource yields an empty list. |

Send a fresh random UUIDv4 in the `Idempotency-Key` header for each intended mutation and reuse it for retries. Treat the key and manage token as secrets. S-04 can carry the token in the manage link’s fragment and exchange it in the request header. Booking responses use `no-store`. The API returns 400 for invalid input, 401 for missing credentials, 403 for policy or challenge denial, 404 for an unknown booking/credential pair, 409 for conflicts or key reuse, 410 for expired holds, 422 for a non-bookable interval and 429 for throttling. Transient backend failures return 503. [HTTP handlers](../src/lib/booking/http.ts)

The server connects to the existing Bookey database with a dedicated login granted `bookey_gateway` and sets that role inside each transaction. The gateway executes named functions. Their NOLOGIN owner writes under RLS. Guests can query occupancy. Customers can read their own history. Active owners and assigned staff can read scoped history; scheduling staff, owners and admins can record walk-ins and closures. [Database permissions](../supabase/migrations/20261207000600_booking_access.sql)

Private Broadcast sends only a resource UUID to an authorized venue channel. The slot picker can poll the public projection every ten seconds. Supabase Auth verifies an optional customer JWT using the installed SDK’s `getUser`. Guest mutation credentials and rate subjects are hashed server-side. Turnstile stays off until configured; verification requires the booking action and supports an idempotent provider retry. [Access and limits](../supabase/migrations/20261207000700_booking_limits.sql) · [Server verification](../src/lib/booking/security.ts)

### Guest verification and quote

The database-backed search links each eligible unit to its Colombo slot picker. The guest sends an email address and phone to `POST /api/guest-code`; the response sets an HttpOnly SameSite session cookie and returns a challenge ID. The [provider](../src/lib/guest/verification.ts) delivers a cryptographically random six-digit code to a private test mailbox. It accepts synthetic addresses on disposable loopback databases. Missing delivery configuration fails closed.

A guest hold requires the challenge ID, code, cookie and matching phone. The database locks the challenge, commits failed guesses, limits it to five attempts in five minutes and throttles resend per email for one minute. The server also rate-limits the requesting IP. Successful verification and slot allocation commit together. Replay can retrieve only the original request’s hold and deadline. The tab keeps its retry parameters in session storage. The code stays out of URLs, browser storage, responses and evidence. No customer account is created. [Migration](../supabase/migrations/20261208001600_guest_verification.sql)

The synthetic quote uses the booking’s existing LKR minor-unit price and fee snapshots. Fixture tax is zero, the fee is due now and the base is due at the venue. Production tax and collection terms await approval. Existing management credentials and staff walk-ins use their original paths.

For an isolated review, run `pnpm build` and `node scripts/guest-hold-preview.mjs`. Open its loopback URL, choose a future Monday, request a code with an `.invalid` email and read the latest file in the printed private mailbox directory. Stop the process to dispose of the database and mailbox.

### Planned integration

The customer-facing manage-link screen remains a later work order. The Owner issues the sole admin identity, and businesses receive server-provisioned accounts. FOUXER suspension must close DB access even with an unexpired JWT. S-03 implements the business lifecycle. Invoicing remains planned. Supabase Auth will own account identity, Realtime will deliver scoped calendar updates and Storage will protect registration documents. A server adapter will verify PayHere notifications and an append-only ledger will reconcile fees and refunds. The browser may request a quote or display a return status. Only verified server/DB transitions may confirm a reservation or post money. PR CI uses a disposable PostgreSQL service and synthetic data. Staging and live settings have separate credentials and approval gates.
