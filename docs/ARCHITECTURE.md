# Architecture

### Discovery and guest continuity

[Route, ranking, disclosure and privacy contracts](DISCOVERY.md) connect the original unit URLs to venue identity. Migration 044 adds the gateway projection, append-only question revisions and an email-verified guest adapter over the existing atomic claim. Server-rendered options are provisional. Term acceptance, change deadlines, exclusion, payment and receipt authority remain with the booking engine.

### Customer privacy

[Policy review, consent, request verification and retention](PRIVACY.md) run through the existing booking, customer and portal authorities. Migrations 041–043 add private RLS tables and scoped functions. Issued JSON is projected on demand. A completed fixture keeps the restricted ledger and audit events while revoking application access.

### Running foundation

The English landing page at `/` is prerendered. Its GET form opens `/search?destination=Colombo&sport=futsal`. City matching ignores case and surrounding spaces. Sport matching uses the catalogue ID. Omitted filters list all eligible units, including unassigned units when sport is omitted. The results render on the server and work without JavaScript. The form announces pending submissions when hydrated. Original Bookey artwork, both themes and the shared [company configuration](../src/config/company.ts) serve the public pages.

### Owner-configured sports and guest discovery

The [forward migration](../supabase/migrations/20261208001500_sport_discovery.sql) adds a read-only RLS catalogue and a nullable foreign key on resources. Existing futsal courts inherit Futsal. Legacy gaming units keep a null assignment. The venue editor saves the sport and inventory fields in the same owner-scoped transaction. Omitting the sport preserves it for earlier callers, and choosing “Sport not specified” clears it. Tests compare the [form options](../src/data/sports.json) with the database catalogue.

Guest search uses the existing restricted booking gateway or the public Supabase RPC with a publishable key. Both use the same database projection. Each request checks listing, publication, business approval and active status. Returned fields are resource ID, unit name, venue name, city, sport ID/label and demo provenance. No persistent result cache sits between a listing change and the next search. [Server query](../src/lib/discovery-server.ts)

The explicit `source=demo` path filters the [fictional venue fixture](../src/data/venues.json) without provider bindings. A live service failure shows an unavailable state. Tests compare the synthetic units with the guest projection after a populated upgrade. Seeded rates and formats appear only in the demonstration.

The [Phase 0 audit](../ops/owner/V2_PHASE_0.md) is a historical inventory, not current hosted acceptance. Recheck actual migration history and protected runtime bindings before a scoped rehearsal. Hosted real token issuance/refresh, role-specific Storage and private Broadcast delivery remain outstanding.

### PostgreSQL boundary

| Relation | Identity and invariant |
| --- | --- |
| `businesses` | Approval is pending, approved or suspended. Only an explicitly registered platform admin can change it through the API. |
| `business_members` | One owner/staff role per Auth identity and business, enforced by a foreign key. Supabase supplies the verified user UUID through `auth.uid()`. |
| `venues` | A venue belongs to one business. Public visibility requires both publication and business approval. |
| `staff_venues` | Composite foreign keys require a staff membership and venue in the same business. Each assignment has a scheduling permission and a manager bit. Managers must have scheduling permission. |
| `resources` | Courts, tables, pools, lanes, PCs, consoles, rooms and areas have stable IDs, sport assignments, listing flags and exclusive-reservation party capacity. |
| `opening_hours`, `price_rules` | Each row references one resource, venue and business together. Recurring weekday hours use Asia/Colombo wall time. Effective price instants use `timestamptz` and amounts use integer LKR minor units. |
| `platform_admins` | Trusted provisioning owns the explicit allowlist. API roles have no write grant. |

Every application relation enables RLS. Guests and customers can read the active, approved, published hierarchy. Staff get private reads only inside assigned venues and change hours only when granted. Owners manage their venues, resources, hours and prices. The Super Admin can approve/suspend businesses, manage membership and oversee inventory. Fixed-search-path predicates in a private schema read membership without recursive policies. Column grants prevent moving established inventory between tenants. A new public table fails CI until it enables RLS and joins the test matrix.

### Booking inventory and HTTP contract

One reservation occupies all its consecutive slots in a half-open UTC range. Transaction-scoped gates order writers: shared configuration access, venue, sorted resource UUIDs, then reservation rows. Configuration writes take the exclusive configuration gate before rows; they serialize across venues. The GiST exclusion constraint also rejects overlaps between held, confirmed, walk-in and closure rows. A single transaction changes the range on a move, preserving the previous booking if validation or the constraint fails. Foreign keys retain referenced inventory. [Inventory](../supabase/migrations/20261207000400_booking_inventory.sql) · [Lifecycle](../supabase/migrations/20261207000500_booking_lifecycle.sql)

For a fresh request the database validates explicit duration against the venue's slot rules, checks the entire span and buffer against Asia/Colombo hours and effective prices, sums weighted unit/player hourly segments and rounds the base once. Snapshotted add-on lines and one configured service fee are separate components. Moves use actual saved duration and preserve saved party/add-ons/policy/cash rather than multiplying an old slot count by today's slot size. The [configuration and quote contract](CONFIGURATION.md) defines arithmetic, legacy recovery, rate corrections and media isolation. Holds expire at ten minutes or the start time, whichever comes first. A minute job expires up to 500 rows per invocation. New claims also release stale holds immediately. Confirmed bookings retain their price, change deadline and allocation on suspension. Confirmation uses pay-at-venue: due now is zero, and the configured venue amount plus customer fee is due at the venue. Non-demo businesses require an explicit operator-owned, default-off pay-at-venue setting; no migration enables a business. Real delivery and scoped hosted activation remain gated.

| Endpoint | Request | Response |
| --- | --- | --- |
| `POST /api/bookings` · hold | JSON `action=hold`, resource UUID, ISO start with offset, positive slot count, original requested minutes, canonical +94 phone, explicit players when required, and selected add-on IDs/quantities. An optional Supabase access token goes in the Authorization bearer header. | 201 with booking ID, UTC range, expiry, change deadline, separate LKR minor-unit amounts and an opaque manage token. |
| Same endpoint · confirm / cancel / move | Action, booking ID and the manage token in the Authorization bearer header. A move supplies the same-venue destination resource/start and the reviewed quote revision; duration comes from the saved span. | 200 with the resulting booking. Retrying an applied operation returns the current state. |
| `GET /api/availability?resource=UUID&date=YYYY-MM-DD` | A resource/date; configured mode adds requested slot count, players and add-on selections. | Legacy occupancy or full-span eligible starts, current policy/catalogue and sanitized closures. Unpublished/inactive resources yield no public data. |
| `GET /venue/UUID`, `/api/gallery/UUID` | Public resource or opaque gallery asset ID only. | Approved active published profile fields and enabled photo bytes; private/no-store image response. No registration path or signed URL. |

Send a fresh random UUIDv4 in the `Idempotency-Key` header for each intended mutation and reuse it for retries. Treat the key and manage token as secrets. The implemented private manage link carries the credential in its fragment, copies it into tab session storage, then clears the fragment. Mutations send it in the request header; the stable ticket QR contains only the booking reference. Booking responses use `no-store`. The API returns 400 for invalid input, 401 for missing credentials, 403 for policy or challenge denial, 404 for an unknown booking/credential pair, 409 for conflicts or key reuse, 410 for expired holds, 422 for a non-bookable interval and 429 for throttling. Transient backend failures return 503. [HTTP handlers](../src/lib/booking/http.ts)

The server connects to the existing Bookey database with a dedicated login granted `bookey_gateway` and sets that role inside each transaction. The gateway executes named functions. Their NOLOGIN owner writes under RLS. Guests can query occupancy. Customers can read their own history. Active owners and assigned staff can read scoped history; scheduling staff, owners and admins can record walk-ins and closures. [Database permissions](../supabase/migrations/20261207000600_booking_access.sql)

Private Broadcast sends only a resource UUID to an authorized venue channel. The slot picker refreshes the public projection every eight seconds; held bookings use an authorized ticket-status refresh at the same interval without resetting an unchanged countdown or focus. Supabase Auth verifies an optional customer JWT using the installed SDK’s `getUser`. Guest mutation credentials and rate subjects are hashed server-side. Turnstile stays off until configured; verification requires the booking action and supports an idempotent provider retry. [Access and limits](../supabase/migrations/20261207000700_booking_limits.sql) · [Server verification](../src/lib/booking/security.ts)

### Guest verification and quote

The database-backed search links each eligible unit to its Colombo slot picker. The guest sends an email address and phone to `POST /api/guest-code`; the response sets an HttpOnly SameSite session cookie and returns a challenge ID. The [provider](../src/lib/guest/verification.ts) generates a cryptographically random six-digit code. MockMailbox delivers it only to a private test mailbox for synthetic addresses on disposable loopback databases. An optional transport supports one configured recipient only in an explicitly selected Vercel Preview; mixed, incomplete and Production settings fail closed. It remains disabled/unconfigured. The [preview contract](GUEST_EMAIL_PREVIEW.md) retains separate protected-hosted authorization and provider-revocation requirements. Adapter/route tests use synthetic credentials and intercept external HTTP; they do not establish real received-inbox proof.

A guest hold requires the challenge ID, code, cookie and matching phone. The database takes configuration/venue/resource gates before the challenge lock, commits failed guesses, limits it to five attempts in five minutes and throttles resend per email for one minute. The server also rate-limits the requesting IP. Successful verification and slot allocation commit together. Replay can retrieve only the original request’s hold and deadline. The tab keeps its retry parameters in session storage. A fresh search leaves time unselected and requires a deliberate available choice before requesting or entering a code. Polling clears an unavailable unclaimed selection. Once submitted, the original request identity is retained independently of changing availability; a negative recovery lookup alone cannot safely release it. Only a matching known terminal rejection with no earlier unknown write permits reselection/reissue. The code stays out of URLs, browser storage, responses and evidence. No customer account is created. [Migration](../supabase/migrations/20261208001600_guest_verification.sql)

The quote uses the booking’s LKR minor-unit price and fee snapshots. Due now is zero; both the venue amount and service fee are due at the venue. Demo labels derive from server provenance. Fixture tax is zero and live tax/cancellation terms still require the scoped activation decision. Owners append records of money received or returned outside Bookey; the provider stub never reports a payment or refund as processed. The [payment contract](PAY_AT_VENUE.md) defines trusted enablement, disablement, retries and preserved obligations.

For an isolated review, run `pnpm build` and `node scripts/guest-hold-preview.mjs`. Open its loopback URL, choose a future Monday, request a code with an `.invalid` email and read the latest file in the printed private mailbox directory. Stop the process to dispose of the database and mailbox.

### Operational calendar and private drawer

The venue selector opens directly onto Today, Month, Day, Week and List. Month/date summaries, resource windows and drawer records come from authenticated portal RPCs. The drawer requires the current tenant/venue assignment on every read and action; a booking reference grants no access. Scheduling staff and owners receive scheduling actions, while payment references and collection/refund controls stay owner-only. Restricted assigned staff have read access without those fields or actions. Owner-created reservations expose supplied name/contact, players, channel and actual creator only to authorized schedulers. Contact is explicitly unverified. Configured bookings expose saved duration, party and add-on components to authorized schedulers. Older/guest contact details without durable provenance and League remain explicitly unavailable.

The calendar refreshes through authenticated four-second polling. A Supabase Realtime client subscription, reconnect/resubscribe behavior and cross-tenant delivery proof remain WO10-C work; polling does not establish that requirement.

The [calendar contract](CALENDAR.md) defines current-hours capacity, Colombo midnight clipping, distinct month IDs, booked-value attribution and recorded-cash dates. The [forward migration](../supabase/migrations/20261211001900_calendar_views.sql) unions overlapping opening hours, preserves existing reservations beneath closed-hour overlays and reports bookings outside current hours instead of clamping occupancy. Quotes accept an exact 24:00 endpoint only when both the preceding day's hours and pricing cover it.

Attendance is separate from reserved inventory and recorded money. Only an explicit authorized completion from recorded check-in sets completed actor/time. Repeated completion is harmless; completed visits cannot regain cancellation, movement, check-in or no-show transitions. A private append-only history records future changes; historical creation times are left unknown. Elapsed time never earns credit. Migration 035 evaluates explicitly completed visits against verified claims and programme gates.

### Owner booking and venue-wide closure

The [owner operations contract](OWNER_OPERATIONS.md) and [forward migration020](../supabase/migrations/20261211002000_owner_operations.sql) add primary Add booking / Closed Today controls beside Today. Selecting an available interval opens the same creation form, with server-generated start options that respect opening origin, minimum duration and buffers. The server recalculates price and compares its revision at confirmation; client amounts are never accepted. Existing manual inventory semantics are preserved for phone/walk-in channels without inventing arrival.

Private booking details retain supplied customer fields and actual creator. They are absent from public projections and restricted-staff responses. The browser keeps an actor/venue-scoped operation UUID and payload fingerprint, with no raw supplied details. A negative lookup never cancels an in-flight write; errors and retries retain that UUID. The committed response remains recoverable after later price changes. An explicit server fence resolves requests lost before writing: it returns an existing winner or stores an immutable abandoned result that rejects all delayed booking/close/reopen attempts. A fresh UUID is allowed only after verified resolution. Late response finalizers compare the current stored UUID and fingerprint before changing retry state.

Venue-wide owner closures are distinct private RLS groups, so they can coexist with preserved confirmed/manual reservations without weakening the reservation exclusion constraint. Authority comes from venue and interval, including future-added resources; a resource snapshot is audit information. The same gated predicate covers quotes, claims, confirmation, manual creation and moves. Closing invalidates overlapping held claims with an audit reason; reopening one group never revives them or removes maintenance/other closures.

Preview fingerprints cover affected reservations, configuration, closure groups and recorded payments. Full-day/from-now changes automatically load a preview; chosen-time edits debounce. An explicit confirmation rejects stale previews. Owner requests recheck active authorization under the venue gate and a business share lock. Existing bookings and money remain unchanged unless an authorized user separately cancels or moves them. No message, charge or refund is sent by closing.

### Venue settings and gallery

Migrations021–023 and the portal's existing Venue settings provide profile, coordinate fallback, multi-range overnight hours, all ten sport/unit assignments, exact ordinary-LKR hourly pricing, fixed add-ons and data-only deposit preferences. Profile/gallery visibility follows the active approved published hierarchy. Gallery upload verifies bytes after private Storage upload and registers a disabled opaque asset; owner alt/order/cover/enable controls determine public eligibility. A fixed server resolver keeps registration documents and signed links out of public pages. The [configuration contract](CONFIGURATION.md) maps implementation, RLS and actual fixture/visual evidence without claiming hosted Storage acceptance.

### Customer service fee for a new venue

The FOUXER administration workspace lists each venue under its owning business. A missing customer service fee keeps new claims unavailable. An administrator may configure LKR 0.00 or a positive amount. The portal route converts ordinary LKR exactly and passes integer minor units to a database operation which verifies the authenticated administrator and the business/venue relationship.

Migration 024 stores an immutable receipt containing the operation, actor, venue, former amount, new amount and timestamp. The operation takes the exclusive configuration gate before the venue gate, while booking claims use the shared configuration gate. A claim therefore snapshots one committed fee. Exact retries read the stored receipt. A request based on a different current fee must refresh. The existing quote and ticket present the fee separately from the venue charge. Booking snapshots and recorded cash retain their original amounts.

The admin tab retains the operation, expected fee and requested minor units in session storage scoped to the actor and venue. It validates the selected business and venue when restoring the pending amount. The current fee comes from the venue list. Retrying the same amount after refresh or reload sends the original expected value, including null. The server can return the old receipt even if another tab changed the venue. A fresh read then displays today's fee separately. A different submission uses the displayed fee as its expectation and a new operation. A definitive conflict clears the pending request and refreshes the venue. [Recovery tests](../tests/integration/venue-fee-recovery-browser.test.mjs)

The fee editor has no authority to change publication, pay-at-venue activation, commission or future subscription terms. Positive fixture bookings use the new synthetic business's inherited DEMO provenance. A non-DEMO business still requires the separate trusted payment-mode decision described in [Pay at venue](PAY_AT_VENUE.md).

### Monthly subscriptions

Migration 025 stores immutable plan versions, effective business assignments and one issued invoice per business and Colombo month. The authenticated portal calculates the same frozen invoice for the administrator, business owner and private print endpoint. The customer service fee, booking collections and subscription balance have independent authorization and ledgers. [Finance contract](SUBSCRIPTION_BILLING.md)

Migration 026 adds an append-only subscription ledger. The verified admin writes through the portal, with a request key, business lock and invoice lock. The same SQL projection supplies the statement, invoice and private print view. An exact retry returns its original receipt. The UI rereads the latest balance after a write. A policy write returns the committed mode. The portal keeps that receipt visible if the next read fails and offers a read-only refresh. [Settlement migration](../supabase/migrations/20261212002600_subscription_settlement.sql)

The owner workspace reads the authorized statement for the selected business on mount, on opening the statement and on refresh. It sums only positive balances marked overdue by PostgreSQL, using integer minor units. The notice shares this read with the statement. Changing business remounts the view, failed reads replace the balance with a visible retry and a manual past-due flag supplies the support links without suppressing the ledger amount. Staff get no statement read. The notice makes no lifecycle or booking writes. [Two-business reconciliation](../ops/reports/V2-WO-06A.report.md)

The standalone evaluator uses a dedicated login with only the billing job role. It takes the business lock before the invoice lock, evaluates Colombo dates and queues one reminder per invoice and stage. DEMO enforcement and manual decisions share the lifecycle transaction, membership changes and provider retry queue. The scheduled adapter rechecks the current block before calling Auth. A manual status decision disables subsequent automatic suspension until explicitly reauthorized. [Evaluator](../scripts/evaluate-subscriptions.mjs) · [Shared provider adapter](../src/lib/portal/provider-sync.ts)

### Business workspace access

[Migration 027](../supabase/migrations/20261212002700_business_access.sql) adds [venue-specific staff grants](BUSINESS_ACCESS.md). Owner-only staff commands lock the business before changing a revision or replacing assignments. Existing desk and setup operations hold a shared business lock and authorize against current membership. Private requests store the operation and normalized intent. Direct authenticated clients cannot mutate memberships or assignment rows.

The server commits pending issuance before calling Auth, then locks the target, verifies any existing identity and finalizes the membership. The password exists only during issuance and the one-time handover. Staff use the same signed epoch and first-password rotation as issued owners. Private document access stays owner or administrator only. New media authorizations and private channel eligibility check current assignments. A signed media URL already issued can last 60 seconds.

Calendar, month and drawer polls carry the membership revision. A changed revision, lost assignment or inactive account unmounts the workspace and stops polling. Check access reads the session and loads a fresh workspace. Each data operation rechecks authorization independently. [Migration 028](../supabase/migrations/20261212002800_access_recovery.sql) sends one resource-only invalidation per active recipient. A topic combines the venue, a membership key and, for staff, an assignment key. Assignment removal retires its destination. Disable, lifecycle blocking and credential rotation change the membership key. A cached subscription can no longer receive new events through the old destination. Clients must resolve the new topic after recovery. Hosted token refresh, Storage and live Broadcast remain unverified. [Disposable service results](../ops/evidence/S-05-business-access/revocation.md)

### Platform access

[Migration 029](../supabase/migrations/20261212002900_platform_access.sql) adds private platform roles, events and read-only targets. The original administrator allowlist remains the only bootstrap. The session lookup routes the workspace. Each protected operation checks current authority in PostgreSQL. Finance writes hold a shared lock on the role until commit. Assignment changes take the conflicting lock and detach open cases. The current assignee and case revision gate closure.

The administrator's read-only view is bound to the actual principal across sessions. [Migration 030](../supabase/migrations/20261212003000_view_scope.sql) reads the current entry and target name independently of calendar data. Login and session refresh use this scope for the banner and Exit. Each entry or date change replaces the calendar and discards late responses. Its query derives the business from the active entry. Entry and exit lock the administrator row and preserve the authenticated actor in the audit history. [Operation and test map](PLATFORM_ACCESS.md)

### Platform controls

[Migration 031](../supabase/migrations/20261212003100_platform_controls.sql) stores one decision per operation and revision in a private, RLS-protected history. The venue lock orders moderation and guest claims. Private schedule reads retain the owner publication and lifecycle rules. Announcements and calendar shortcuts use the selected business as their audience. The portal checks membership at each read and administrator authority at each decision and export. [Operations, projections and verification](PLATFORM_CONTROLS.md)

### Optional authenticator

[Account security](../src/components/portal/authenticator.tsx) appears in the business and administration workspaces. The [SDK adapter](../src/lib/portal/authenticator.ts) operates with the signed-in user's token. Only the private enrollment response carries a setup URI and manual key. Code verification requires the same principal, verified TOTP and AAL2 before the server replaces its HTTP-only cookie. Sign-in reloads preserve the challenge. Cancellation leaves password access available. A digest binds each verification, cancellation or removal to the exact setup the user saw. A stale operation clears setup material and reloads current status. The workspace remounts after verification and drops obsolete administrator reads. Removal requires AAL2 and requests local sign-out. Sign-out invalidates pending session reads before requesting logout. If Auth is unavailable the portal hides private content, keeps the cookie for retry and distinguishes removal from incomplete sign-out. A read-only administrative view remains bound to the real actor and cannot manage factors.

[Migration 032](../supabase/migrations/20261213003200_authenticator.sql) reads Auth sessions and verified factors inside restricted functions. The [portal](../src/lib/portal/server.ts) forwards only verified subject, session ID, expiry, assurance and credential epoch. Sensitive SQL also checks the session owner, expiration, factor association and current role. [Migration 033](../supabase/migrations/20261213003300_assurance_recovery.sql) rotates each affected membership’s random destination on verification and removal. Pending setup preserves delivery. Previously joined sockets cannot resume delivery after removal. Direct writes to Auth tables are outside the app. An issued account stages its new epoch and audit under lock before Auth invalidates old sessions on password rotation. The same Auth update writes a predecessor and successor epoch to administrator-controlled metadata. A lost response triggers readback. If both responses are lost the next authenticated sign-in can finalize the matching unexpired issued account under lock. Both paths share one audit under the real actor. A pre-update failure leaves the temporary password retryable.

[Provider execution](../ops/evidence/S-05-authenticator/service.txt) and [governance trace](../ops/reports/V2-WO-06B.report.md) separate the disposable service, browser fixture and remaining hosted gates.

### Customer access and booking ownership

[Migration 034](../supabase/migrations/20261213003400_customer_accounts.sql) adds five RLS-protected relations. No browser or runtime role receives table privileges. The portal executes a scoped function with the verified subject, assurance and session. An active customer profile and a live, locally admitted session are required. A profile lock orders changes, claims, blocking and logout. Session revocation commits before the provider call. A later authenticated login uses a new session.

The [customer route](../src/app/api/customer/route.ts) uses an independent HTTP-only cookie, a session-bound request header and strict same-origin POSTs. Code-only email confirmation and password recovery use the installed SDK. The [account contract and trace](CUSTOMER_ACCOUNT.md) describe delivery gates, guest capability separation, receipt snapshots and deferred work.

### Verified reviews, League and venue history

[Migration 035](../supabase/migrations/20261216003500_reviews_league.sql) adds eight private RLS tables with immutable writes and no direct runtime grants. [Strict commands](../src/lib/community/server.ts) run under the current portal identity. Customer profile, business assignment and reservation locks order competing changes. A receipt binds actor, operation and payload. A stale version fails before a new snapshot can replace a decision or reply.

The gateway reads only the public venue projection. Portal projections scope visits by selected venue and finance permission. Completion, claim, correction and refund triggers reconcile append-only points against reservation and payment history. Commercial enablement is absent. See [policy, trace and worked example](REVIEWS_LEAGUE.md).

### Analytics and insight access

[Migration 036](../supabase/migrations/20261216003600_analytics.sql) reuses calendar resource windows, billing assignment precedence, immutable monetary records and verified claims. It adds indexes and scoped functions without client table access. Portal POSTs check the session, validate the bounded filters, then recheck the role and scope inside PostgreSQL. Each CSV or PDF obtains fresh figures. Finance receives only the invoice cohort. View-as and Support have no report access.

The [report contract](ANALYTICS.md) lists date attribution, cohort limits and reproducible examples. Public sport insights read only a thresholded aggregate through the gateway. The server's optional suggestion cache never substitutes for authorization. [Evidence](../ops/evidence/S-06-analytics/README.md)

### Notification, case and editorial boundaries

[Migration 037](../supabase/migrations/20261217003700_notifications.sql) records versioned source events and unique recipient/channel copies inside source transactions. Private RLS tables deny direct app access. Inbox visibility reuses verified claims, memberships and venue assignments. A separate no-login worker role can claim and fence attempts. The [runbook](NOTIFICATIONS.md) describes the last consent and source checks, ambiguous acknowledgements and external delivery gates.

[Migration 038](../supabase/migrations/20261217003800_refund_review.sql) keeps offline refund review separate from the move or cancellation. Reuse the ledger summary and reservation lock at dispatch and restrict the live amount to the claimant and current owner. No money operation is added.

The existing dispute assignment revision also controls private notes and requester replies. Existing notice decisions gain timed visibility. A no-store gateway projection rechecks current listing visibility and the private rehearsal gate for every spotlight read. No new public storage or external communication path.

### Sport identity and operational motion

[039](../supabase/migrations/20261217003900_resource_sport.sql) joins the selected resource to the sport catalogue inside the existing public profile projection. Search and direct venue links display the same activity. Missing sport data leaves the venue accessible. Authorization, booking writes and the tier ledger are unchanged.

[Motion](MOTION.md) is a progressive enhancement. Inline SVG and semantic text render first. Visible components request the existing Motion mini entry point asynchronously. The hook observes intersection, document visibility and reduced-motion changes. The workspace reserves a viewport during session and venue reads. The loading timetable also reserves space for rows so that the desk tools do not jump through the viewport. Guest recovery uses one instruction line. Native focus and request recovery operate independently of animation completion.

### Language, offline scope and public search

[WO-09A](LOCALIZATION.md) uses a server-read language cookie and a shared React provider. Profile language is opt-in for that account. Switching language updates labels without recreating the booking form. Calendar input, quote and operation identities retain their existing types.

The optional [worker](../public/sw.js) installs a versioned six-file shell. Only exact public asset requests can read it. Other navigations require a network response or get a static no-store 503. Login state never enters the worker. Private responses carry no-store and crawler restrictions. Session changes clear scoped session storage and retained pages revalidate before becoming visible. A customer broadcast also replaces an unfinished reservation form synchronously, so stale responses cannot populate the next account’s form or restore a private credential.

[Migration 040](../supabase/migrations/20261217004000_public_index.sql) returns only eligible canonical resource IDs to the gateway. The venue request reads the public profile and reviews once for both HTML and structured data. No admin client, visitor-supplied host or persistent listing cache participates.

### Booking extras

[WO-10B](BOOKING_EXTRAS.md) adds a private plan over existing reservation rows, terms and ledger. Migration 045 serializes writers under the configuration and venue gates, then locks selected resources in UUID order. One transaction owns all requested occurrences. The private file proxy rechecks current authority after Storage reads. Delivery and Storage tests use intercepted synthetic fixtures.

### Pending integrations

Private tickets and customer booking management are implemented, including lost-success recovery and policy-bound cancellation/rescheduling. Issued business accounts, suspension checks, local Auth/Storage mocks and portal operations are also implemented. Real guest delivery, trusted ingress, hosted Auth issuance/refresh, Storage and private Broadcast proof remain outstanding. Messaging and receipt delivery in the drawer are explicitly not configured.

Hosted scheduling, reminder transport, remaining customer details and later product slices follow the [delivery map](../ops/owner/V2_DELIVERY_MAP.md). Pay-at-venue remains the current model; a later gateway requires separate provider/callback verification. Only verified server/database transitions may confirm a reservation or append a financial record. PR CI uses disposable PostgreSQL and synthetic data. Hosted activation and customer release retain separate approval gates.
