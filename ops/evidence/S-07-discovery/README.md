# WO-10A · Local review evidence

[Original source 1f4c270](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/1f4c270bf72c31403787010aa97636196e0fa319) · [Contracts](../../../docs/DISCOVERY.md) · [Command tails](checks.txt) · [Capture index](captures.txt) · [Performance samples](mobile.txt)

Production Next server on loopback, disposable PostgreSQL 17.12, synthetic Auth, storage, location and mail. No hosted resources. The 29 masked images were inspected locally. Only dimensions and hashes are in git under the [Owner publication restriction](../../owner/OWNER_DECISIONS.md). A successful [draft workflow](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/50/checks) generates fresh masked captures under discovery in the seven-day browser-report artifact. Captures can vary with timing, fonts and browser versions.

## [Review correction 9230f44](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/9230f440cd2b841bfd6c37ab169672075d553d13)

[Correction results](review.txt) cover both cancellation paths and the 5 km keyboard view sequence. Capture hashes reflect this corrected source. The original configuration evidence exceeded its unchanged image limit. Re-encoding from masked PNG preserved all 60 dimensions while reducing the JPEG total by 762,286 bytes. No public image files were added.

[Account change checks](account-switch.txt) cover pending reads on two public pages, one missed sign-out event, stale writes, fresh question attribution and a late completion after sign-out. Raw responses, scopes and images stay local.

[Recent search checks](history.txt) include server, hydrated and cleared geometry, wrapped labels, keyboard focus and eight populated-history transitions per width in each of two runs.

## Independent checks

- [Fixture](../../../tests/integration/discovery-fixture.mjs) selects two businesses, three published futsal venues, four units and an unpublished venue. [HTTP](../../../tests/integration/discovery-http.test.mjs) races two independent clients. One reservation, zero payment entries. At 10:30 the overlap removes Court B. At 11:00 it returns. A 30-minute buffer excludes a 09:00 start, a 13:00 owner closure is labelled, 15:00 is clear, and the other business remains visible during the race. Independent checks cover hidden, pending and suspended listings, tied pages, verified questions and moderation.
- [Browser](../../../tests/integration/discovery-browser.test.mjs) selects B on the warmed two-unit listing. Removing A leaves B in canonical, schema, sitemap and search. B starts 10:00 Colombo, 04:30 UTC on 7 January 2030. Two 30-minute slots, four players, two teams. Base 300000 + 4 × 12550 + 5000 = 355200 LKR minor. Base changes to 350000. HTTP 409 leaves zero claims. The same start now shows 405200. Delayed success, offline/reconnect, reload and an 800000 base edit preserve that amount. Publication of terms v1 requires a fresh checkbox. One confirmed booking, no online payment.
- The downloaded JSON total and components match the database. The ICS spans 04:30–05:30 UTC. zbarimg decodes the rendered QR to the same full reference. The authenticated desk records check-in. The manual composer omits the reference and private capability. Supplied details reach the owner and assigned scheduler only. [Deletion test](../../../tests/db/privacy.test.mjs) verifies separate profile files, failed transaction rollback and reviewed removal.
- Reduced motion and keyboard path. Map, venue, details, hold, ticket at 360px. Grid, games and reserve at 360, 768, 1440 and 3840px in both themes. 29 axe scans and no horizontal document overflow. Language switches check layout and English fallback, without claiming translation sign-off. Browser location is synthetic, allowed once and separately refused.

## Reading the logs

The last two blocks in checks.txt are earlier regression runs before the checkout rendering change. Other blocks are the checkout revision. Exit codes come from the local runner. The full PR workflow independently exercises the submitted head. Sample arrays in mobile.txt are performance fraction, LCP in milliseconds and CLS per run. Mobile Chromium uses the [existing settings](../../../lighthouserc.cjs) at 360 × 800, simulated 150 ms RTT, 1638.4 Kbps, 4× CPU. Run [the fixture measurement](../../../scripts/discovery-performance.mjs) separately from parallel test workers.
