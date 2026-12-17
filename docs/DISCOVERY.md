# Discovery and booking navigation · WO-10A

The stable venue identifier is the published profile's venue UUID. Keep /venue/{resource UUID} for existing links. The canonical URL uses the lowest eligible resource UUID in index_units for that venue, without query parameters. Resolve it on each request, using the configured public origin. Withdrawing it promotes a published sibling in metadata and sitemap. A withdrawn resource URL fails closed. Never redirect a reservation to the new representative.

GET /search carries public criteria. Preserve them in venue links. Start a single /reserve request with the explicitly chosen unit, Colombo day, time, duration and party. The booking engine rechecks eligibility and the exact quote. Multiple matching units are informational pending WO-10B. No location fix, supplied details, verification or management proof in these URLs.

## Selection and ordering

[Migration 044](../supabase/migrations/20261217004400_discovery.sql) reads the public unit, profile and approved review projections through the server gateway. Match exact city or area ignoring case. Empty dates browse current published hourly rates by basis. Dated filters and price order use the total including the service fee for the requested duration and players before optional extras. Dated starts require a compatible slot multiple, opening hours, active payment mode, capacity, buffer, no blocking overlap and a full ten minutes for verification. The count groups distinct units at one venue, sport, duration and start after filtering. A simultaneous successful claim can invalidate it. Cancellation eligibility checks the recorded change window. For an in-window pay-at-venue cancellation, unpaid balances clear. Any net collection including the service fee becomes an offline refund obligation. Bookey does not transfer funds. O-05 remains a proposal pending approval for live terms.

[Comparison](../src/lib/find.ts) uses eight rows per page and clamps the final page. Ties end in resource UUID order. Top picks weight the approved average by count / (count + 5). Rating uses the approved average alone. Popularity counts the last 30 days of confirmed, completed visits claimed by an eligible profile without a correction. Zero evidence gives no score. Destinations sum each matching venue once. No offer catalogue exists, so there is no advertised discount. Similar listings share the published sport and city, with one link per other venue.

[Map source](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_50m_admin_0_countries.geojson) · [public domain terms](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/README.md#L7-L9). The local file contains the unmodified MultiPolygon coordinates for ADM0_A3 LKA from Natural Earth 5.1.2 at 1:50m. The map and numbered links share a longitude/latitude projection. Zoom scales both. No tile calls, geocoding or customer marker. Use the ordered list for coincident or absent points. Directions are an explicit public venue map link. Near me accepts a browser fix with positive accuracy within 5 km and valid bounds. Haversine distances use a 6371 km sphere. Unknowns sort last and cannot match a radius. The location lasts for the current document only. View and page switches retain the fix in memory. Reloading requires another explicit fix. Without it a radius search offers to remove the filter. Recent history contains up to four catalog sport IDs only.

## Access and continuity

- [Questions](../src/components/community/questions.tsx) go through verified customer sessions and current business owner checks. Moderators inspect both texts for personal details. New replies hide any previously approved pair. A unique revision key rejects concurrent decisions. Public data contains just approved text. Platform audit keeps reason and actor.
- The initial reserve HTML carries only public options. Live reads recheck them. Checkout compares the selected revision within the guest transaction. A mismatch rolls back the claim and challenge consumption together. Lost-reply recovery uses the same request and proof, without copying notes, name or OTP into pending state. A replay cannot overwrite stored details. A changed agreement requires explicit review.
- Email OTP proves email access. Supplied phone and name remain unverified. The existing scoped drawer gates contact, team and request fields. The existing file function includes only online details for a proved booking or claimed bookings. Reviewed completion clears those details and authored Q&A in the same transaction. Private data stays outside discovery, QR, recent searches and the service worker.
- The printed full reference doubles as the check-in PIN accepted by the authenticated venue desk. QR contains that reference. It grants no manage access. Downloads re-read the authorized ticket. Calendar times are UTC. The manual composer carries venue, time and state only. No payment, external send or atomic multi-unit claim.

## Requirement trace

| Owner | Path | Checks |
| --- | --- | --- |
| 5.1–2 | Search, location, ranking, views, inventory | [HTTP](../tests/integration/discovery-http.test.mjs), [browser](../tests/integration/discovery-browser.test.mjs) |
| 5.3 | Venue, canonical, moderation | [Index](../tests/integration/localization-index.test.mjs), HTTP and browser above |
| 5.5–6 | Reserve, hold, terms, ticket and desk | Browser above, [privacy](../tests/db/privacy.test.mjs), [replay](../tests/integration/privacy-terms.test.mjs) |
| 5.10 | Group completion | Deferred to WO-10B |
