# WO-10A · Complete customer discovery, venue pages and guest details

**DRAFT.** Dispatch after WO09B acceptance and healthy main. Branch `sprint/S-07-discovery`. [Parent scope](V2-WO-10.md) · [Owner directive §5.1–5.3, 5.5–5.6](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Finish the customer's search → compare → venue → details → verified reservation journey using actual approved inventory and the accepted quote, hold, account and private booking-details contracts. Extend existing search, venue-directory, reserve, ticket and manage surfaces; do not restart them. Preserve the guest's ability to book without registration.

## Search and results

- Support city/area, selected date, explicit start/duration, sport, party/team size and required unit count. Keep the user's choices through results and venue navigation, with validated URL state and clear corrections for unsupported combinations.
- “Near me” requests browser location only after the user's action. Validate coordinate bounds/accuracy and provide manual destination entry if unavailable/denied. Show distance only when both locations are known; label straight-line distance honestly and do not invent journey times.
- Provide list, grid and map views with equivalent results/filter state. Choose a map adapter only after checking its official usage/attribution limits; no paid account or leaked server key. A missing/failed map retains a complete accessible list. Missing venue coordinates remain unknown.
- Each result uses approved gallery images, name/area, eligible rating/count/category label, configured facilities, relevant server price, favourite state and truthful booking/policy tags. Image carousels are lazy, keyboard/touch accessible and stable in layout.
- Implement price, sport, rating, facilities, distance, cancellation, pay-at-venue, time-of-day and open-now filters. All derive from the same authorized public projection. Treat unknown values explicitly; never present unsupported payment or cancellation promises.
- Provide top-picks, price, rating, distance and popularity sorting with documented deterministic rules and stable tie-breaks. Popularity requires a defined window and actual eligible aggregate; missing data is not an invented rank.
- Slot scarcity means server-derived currently claimable matching inventory for the selected request. A cached count is not a guarantee; the atomic booking engine decides the actual claim. Owner closure labels match the requested date/time.
- Recent searches store only necessary public search parameters, with clear removal. Popular destinations/deals use configured published content and measured aggregates; empty states replace fabricated venues or discounts.

## Dedicated public venue experience

Define a stable route and canonical identifier using existing venue identity; document the route contract before implementation. Server-render only approved/published/active venue fields and metadata.

Provide gallery, sticky Overview/Games & Prices/Facilities/House Rules/Reviews/Location navigation, resource availability table, next available choices, quote breakdown, actual policies, map, five review category scores and eligible reviews. Similar venues use documented sport/location criteria and the same visibility predicates.

A Q&A flow has bounded questions/answers, moderation, role checks and public/private projections; no unverified customer or personal details in public content. Owners reply only for their own venues. Platform moderation is audited and stale edits cannot overwrite newer decisions.

The resource table retains exact unit identity, starts, slots/duration and capacity. Multi-unit requests must use the accepted atomic group contract when WO10B lands; until then do not falsely confirm separate resources as one transaction. Identify the remaining dependency in the report and close it during WO10B integration.

## Guest details and pricing continuity

- Complete name, supplied contact, players/teams, special requests and configured add-ons. Reuse the WO05 private details and exact-money snapshots, rather than parallel tables or client-authored totals.
- Distinguish supplied name/contact from the identity actually verified by OTP or registered authentication. Never reconstruct contacts from hashes or convert owner/customer entry into verified identity. A guest remains a guest unless they deliberately claim the booking through the accepted account proof.
- Owner and assigned authorized staff see necessary supplied details; public, foreign-tenant and restricted staff cannot. Apply the privacy export/deidentification and no-store contracts. Do not leak fields through URLs, logs, general outbox events or public availability.
- Price changes before a hold require a fresh server quote; the held snapshot remains stable through later configuration changes. Explain players, duration, add-ons, service charge and only actually configured taxes. No tax is invented.
- Preserve explicit start selection, hold countdown, request identity, reload/lost-reply recovery and all cancellation/move money rules. Changing date/resource/party size invalidates incompatible choices visibly rather than booking a hidden default.
- Complete ticket/PIN/QR, calendar file, directions, receipt download, share and management entry points using the existing contracts. Verify the QR with the independent decoder and same-venue desk path. Public/manual share content must exclude reusable management capabilities and unrelated private data.
- Keep pay-at-venue and bank-transfer/gateway states truthful. No new external payment or message is implied by finishing this UI.

## Tests and evidence

Real DB/HTTP tests prove public visibility for published/pending/suspended/closed venues, private details isolation, filter/sort determinism, bounded pagination, cross-tenant Q&A denial and reviewed moderation. Hand-reconcile displayed price and scarcity with authoritative quote/inventory for selected times, party size and units.

Browser journeys at360px/tablet/desktop/4K: location allowed/denied; all views/filters/sorts; venue gallery/nav/availability; guest details/add-ons; verified hold→confirmation→ticket→manage; favourite/account continuity; closure and stale-slot conflicts. Include keyboard/axe, both themes, reduced motion, slow network, console errors and truthful empty/loading/error states.

Check actual SSR HTML, SEO/canonical/schema fields, generated calendar/receipt files and public-share payload. Measure results/venue/booking performance with representative approved synthetic data, at least three mobile runs using the hardening budget.

Report `ops/reports/V2-WO-10A.report.md`, update route/data contracts and requirement trace, and provide reviewed captures in `ops/evidence/S-07-discovery/` (<=2,000,000 bytes) under current publication authorization. Full final-head CI is required. Real venue content, actual provider activation, atomic extras and hosted release remain their explicit follow-up gates.
