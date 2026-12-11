# Bookey by FOUXER

Bookey is a Sri Lankan sport and gaming venue booking platform with Customer, Business and FOUXER Admin portals. The current product contract is the [Owner v2 directive](owner/V2_MASTER_DIRECTIVE.md), its later [delivery instructions](sprints/V2-WO-03.md#delivery-sequence-after-acceptance), and the Owner's current repair/rehearsal instructions. The [delivery map](owner/V2_DELIVERY_MAP.md) assigns the complete scope; the [board](BOARD.md) and executed reports establish progress.

This brief describes required behavior, not a claim that every feature or hosted integration is complete. The earlier commission-first model, mandatory guest account and gateway-first delivery sequence are superseded.

## Product and roles

Customers search, compare and reserve a specific time and unit. Guests can book without creating an account, using the accepted verification flow. Registered customers add private history, favourites, profile/security controls, verified reviews, Bookey League and privacy requests.

The catalogue covers futsal, snooker, 8-ball, swimming, indoor games, indoor tennis, indoor badminton, indoor table tennis, PS5 gaming and gaming PCs. Use an extensible sport/resource model and understandable court/table/pool/lane/console/PC/room/area labels. A configured party capacity does not silently turn an exclusive resource into shared inventory.

Business Owner, Manager and Staff access is isolated by business and assigned venue, with explicit operation permissions. FOUXER Super Admin, Finance and Support authority is separately scoped. FOUXER provisions businesses; credential issuance, first-login changes, suspension, revocation and reinstatement are audited and must affect existing sessions as defined by the security contract.

## Customer journey

Search by destination, date/time, sport, party size and units; use truthful list/grid/map results, filters and sorting. Approved venue pages show actual gallery, facilities, resources, prices, policies, eligible reviews and location. Unknown data stays unknown.

A customer deliberately chooses an available time, supplies details and configured add-ons, verifies the required identity, and receives an atomic ten-minute hold with a visible countdown and server quote. Confirm the enabled payment mode, then issue a stable ticket with booking identity, QR, calendar, directions, receipt/share and authorized manage/rebook actions. Preserve request identity through lost replies and reloads. Availability changes and venue closure must never silently change the chosen time.

Waitlists, recurring bookings, atomic multi-unit groups, private invites, contribution records, promotions and bank-transfer receipt review remain part of the agreed complete scope. Their claims must be supported by actual implementation and tests, not placeholder controls.

## Business and FOUXER operations

Keep the business calendar first: month/day/week/list, resource timetables, seven clear states, scoped booking drawer and audit history. Today, add a walk-in and close today are quick, accessible actions. Owner-created bookings share the guest inventory engine. Venue closure preserves confirmed bookings and recorded money unless a separate explicit action changes them; reopen only the selected closure group.

Complete venue profile/gallery/address/location, all sports/units, opening hours, capacity/duration/buffers, maintenance, exact hourly/per-player pricing, add-ons and deposit preferences. Configuration edits affect future quotes and never rewrite historical snapshots or collections.

Business analytics, finance, CRM, reviews, notifications and staff settings use authorized data. FOUXER manages lifecycle, configurable subscriptions/invoices, manual payment records, grace/suspension policy, governance, moderation, content, support and observed health. A chart, insight or status badge must disclose its real data basis or unavailable state.

## Money, identity and privacy

Keep pay-at-venue. Payment gateway integration is deferred by the Owner. Existing offline payment/refund entries record external events; they do not mean Bookey charged a card, transferred money or verified a bank receipt. No live provider activation, commercial price, tax or legal term is inferred from a fixture.

FOUXER's current revenue model is configurable monthly business subscriptions plus a transparent configurable customer service fee. Keep venue collections, subscription obligations and any separately configured commission distinct. Calculate exact LKR amounts on the server, snapshot components and preserve append-only records and bounded reversals. A browser redirect or receipt image cannot establish payment.

Store instants in UTC and display Asia/Colombo. Distinguish supplied contact from verified identity; normalize supported +94 numbers. Use minimal private data, verified export/deletion requests, consent/preferences and explicit approved retention rules that preserve required accounting facts.

English remains usable, with Sinhala/Tamil catalogs and fonts. Translation and legal review status must be explicit. Approved FOUXER contacts come from `src/config/company.ts`; never invent real venue or company details.

## Engineering and delivery

Keep the established pinned Next.js/TypeScript/Tailwind/component stack, Motion, Supabase PostgreSQL/Auth/Storage/Realtime, Vitest/Playwright/axe, GitHub Actions and Vercel. Verify official APIs before integration and record any approved stack change. Use original navy/ivory/gold Bookey artwork, mobile-first layouts from360px to4K, light/dark themes, keyboard access, reduced motion and fast booking input.

Use database exclusion constraints and transactional, canonically locked writers for inventory. Prove one-winner overlapping claims, adjacent success, rollback and expiry. Enable/test RLS on every application relation and verify actual role/operation denials against PostgreSQL. Keep runtime credentials server-only and out of Git, screenshots and logs.

Follow the [delivery protocol](PROTOCOL.md). One active implementation PR, focused work orders, conventional commits, forward migrations and synthetic fixtures. Current-head required CI includes lint, typecheck, unit, real DB, browser/axe, production build and Lighthouse; failed/skipped checks cannot become a pass. Record what ran, its evidence and what is NOT RUN in `docs/PROGRESS.md`.

A successful build or fixture suite is development evidence. Before calling Bookey ready to sell, a protected hosted rehearsal must prove owner onboarding, a real guest email code, booking and same-booking QR check-in, and venue isolation. Use the [hosted execution plan](owner/V2_HOSTED_EXECUTION_PLAN.md) with actual reviewed inputs. Do not change live data or launch publicly based on fixture evidence. Ask the Owner only for a genuinely missing decision/access after preparing a concrete reviewable step.
