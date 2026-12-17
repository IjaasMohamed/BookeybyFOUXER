# Discovery and booking navigation · WO-10A

The stable venue identifier is the published profile's venue UUID. Keep /venue/{resource UUID} for existing links. The canonical URL uses the lowest eligible resource UUID in index_units for that venue, without query parameters. Resolve it on each request, using the configured public origin. Withdrawing it promotes a published sibling in metadata and sitemap. A withdrawn resource URL fails closed. Never redirect a reservation to the new representative.

GET /search carries public criteria. Preserve them in venue links. Start a single /reserve request with the explicitly chosen unit, Colombo day, time, duration and party. The booking engine rechecks eligibility and the exact quote. Multiple matching units are informational pending WO-10B. No location fix, supplied details, verification or management proof in these URLs.
