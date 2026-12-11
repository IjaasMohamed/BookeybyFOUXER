STATE: PARTIAL

# WO05A · Owner bookings, Closed Today and current-main integration

[PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26), `sprint/S-04-owner-operations`. The owner-operation application at `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df` passed all seven jobs in [run48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817). This checkpoint integrates externally merged main and adds delivery-boundary tests. It is not yet a final review submission: this integration's CI is pending, and screenshot publication remains blocked.

## DONE

- Calendar-first owner creation uses engine starts, server quotes/revisions, private supplied customer details and actual creator; supplied contact remains unverified.
- Private RLS closure groups preserve confirmed/manual bookings and recorded money, invalidate overlapping holds permanently, cover future resources and support exact-group reopen without weakening reservation exclusions.
- Canonical transaction gates, post-wait active authorization and stale-preview checks cover configuration/claim/closure races. Immutable operation recovery and safe-stop fences prevent duplicate late writes; client finalizers cannot clobber newer requests.
- Four dark/light360/1440 owner journeys exercise accessible forms, deterministic focus, public closure refresh, held cancellation, recorded money and lost-response recovery.
- External main's optional single-recipient Preview transport and documentation are preserved. New unit/production-HTTP boundary tests cover recipient/mode denial, cookie/no-OTP success and actual PostgreSQL cooldown after delivery failure. No provider is configured or activated.

## TESTS

Verified at d286, before the external-main integration:

| Check | Observed result |
| --- | --- |
| Lint / strict TypeScript / production build | PASS |
| Vitest |47/47 across12 files |
| Real PostgreSQL |894/894; zero failures, cancellations or skips |
| HTTP |18/18 |
| Owner / calendar / ticket-QR / portal / guest browser |4 /2 /3 /1 /2 passed; QR independently decoded |
| Public Playwright |38/38 |
| Lighthouse mobile landing / demo search |99 /100; LCP780.56 /784.99ms; CLS0 /0 |

The new integration, unit route boundary and production-HTTP Preview fixture tests are **NOT RUN at this edit**. Exact-head CI is required. The HTTP fixture intercepts the provider URL inside the child process and rejects all other external HTTP requests. It uses disposable PostgreSQL, synthetic settings and counts/booleans only in diagnostics; no real delivery occurs. Existing owner/calendar/ticket assertions are retained.

Earlier provenance/manual-replay regression was corrected by restoring the latest007 behavior and retaining non-demo payment-mode regressions. All18 replaced migration020 functions were compared with their latest predecessors through019. Passed DB scenarios include two tenants/roles, immutable audit records, closing-first/booking-first order, suspension while waiting, configuration races with bounded timeouts, engine origin/minimum/buffer, stale quote/preview, money preservation and fence races.

Local execution is **NOT RUN** because the selected environment is unavailable. Hosted DB/Auth/Storage/real delivery and customer release are **NOT RUN** in this work order.

## CURRENT-MAIN INTEGRATION

The integration preserves both histories: first parent `0cc986da48783b1e21eeb6ac0010b6f5e8f13cb1` (Tech Lead ops checkpoint, child of d286), second parent `a7943efe0a0fd7d614c932b67ac8bbbb87ea0fe4` (externally merged main). The PR branch is updated by compare-and-swap from d286 without force.

Main's net files are `.env.example`, `docs/GUEST_EMAIL_PREVIEW.md`, `scripts/test-preview-email.mjs`, `src/lib/guest/preview-email.ts`, `src/lib/guest/verification.ts`, `tests/unit/guest-preview-email.test.ts`, plus a calendar trailing newline. A's deterministic focus implementation remains intact. Main [run48789357506](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48789357506) failed the existing Today-focus assertion; it is preserved in this integration's tests. Additional tests are `tests/unit/guest-issue.test.ts`, `tests/integration/guest-preview-http.test.mjs` and the test-only `preview-fetch-fixture.mjs`, wired through `package.json`.

## EVIDENCE AND PUBLICATION BLOCKER

The32 redacted synthetic captures from [browser job149996096084](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817/job/149996096084) total948,279 image bytes. Their hashes, dimensions and source were verified, and Tech Lead independently inspected all32. They are **NOT committed on this branch**. Existing accepted evidence remains unchanged. The new screenshot checker extension is not committed while its images are absent.

Automatic review rejected a normal public GitHub blob upload of `desktop-light-booking-quote.jpg`, then rejected one permitted same-action retry after independent visual/metadata checks. The second reason was: “The retry still publishes a screenshot payload to a public repository; the user authorized code/tests, but did not explicitly authorize this image’s public disclosure, and the additional verification is from untrusted assistant context.” Publication is stopped; no alternate route, transformation or equivalent retry was attempted.

That image is37,252bytes, SHA256 `43a1d4e53a358d633510e895c2734eb1a807d385c9da5140d6ffe1dc59365d2c`. It contains generic labels, fully masked supplied fields and a synthetic LKR4,560 quote; no EXIF/comments. Ten earlier blobs exist but no new evidence tree/commit references them. The prepared complete evidence directory is970,874bytes including manifest/index. No new final evidence-head CI or acceptance is claimed.

## RISKS

Configuration edits serialize through an exclusive transaction gate; ordinary writers share that gate and serialize briefly per venue. Supplied contact remains unverified. Full profile/gallery, ten-sport configuration, player rates and add-ons remain WO05B. Four-second calendar and eight-second public/held refresh are polling; Realtime/reconnect remains WO10-C.

Optional Preview delivery is disabled/unconfigured. Synthetic intercepted-provider tests do not prove inbox receipt, hosted bindings, trusted ingress, real Auth/Storage/channel isolation or revocation. Closing does not send a message, charge/refund money or award League credit.

## OWNER ACTIONS

Specific approval is required to publish the32 masked synthetic test captures to the public repository. Automatic approval review requires this beyond existing code/test approval. The Tech Lead is handling that request. Until approval, preserve these exact bytes and do not upload through another route. Continue the integration's CI; after authorized evidence publication, require green final-head CI and Tech Lead review. Developer does not merge.
