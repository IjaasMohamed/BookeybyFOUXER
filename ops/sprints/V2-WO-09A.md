# WO-09A · Language settings, safe offline shell and public SEO

**ACCEPTED.** Submitted `f40f3646539b5b4c0beac9f85a4c722ed13e6bcd`, integrated main `1f49565b1d2844b5f3b58ec2373daf690fe368d2`. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7801238408) · [Integrated review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/48#issuecomment-7802382589) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50015321117) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50019298746) · [Report](../reports/V2-WO-09A.report.md) · [Parent scope](V2-WO-09.md) · [Owner directive §5.7, 5.10, 8](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Make the existing customer, business and FOUXER experiences installable and language-ready without exposing private data offline or presenting stale availability as bookable. Reuse the existing `src/app/manifest.ts`, original icons, metadata, locale formatting and accepted identity/session contracts.

## One Developer, three connected parts

1. Inventory visible and accessible copy from the root layout through search, venue, reserve, ticket, manage, account, business, admin and the other public pages. Include shared drawers, notices, forms, errors and templates. Extend the [existing language setting](../../src/lib/customer/client.ts). Tie a typed catalogue check to the rendered surfaces. Exercise English, Sinhala and Tamil with actual script samples, local fonts and explicit fallback. Track generated translations and outstanding human review separately.
2. Keep the [existing manifest](../../src/app/manifest.ts) and brand icons. Add the versioned public shell. Prove its static cache boundary at first install, on an update, after a failed update and between two signed-in users. A browser cache entry, an open restored page and a service-worker response are distinct places to inspect.
3. Start from the [existing venue page](../../src/app/venue/[resource]/page.tsx) and server-side listing rules. Derive SEO from the same public state. Test a listed venue, a second unit at the same venue, a hidden venue and a suspended business. Check canonical and sitemap behavior on status changes, an unknown origin, tracking queries and a missing or unavailable listing.

### Independent review cases

- Change languages during slot selection and during a resumable request. Preserve the Colombo instant, exact LKR amount, input values, current identity and one operation. Confirm a guest choice persists and a previous account’s preferences or private state never bleed into another account. Inspect calendar, refund review and booking confirmation in each script at 360px, on a wide screen and using the keyboard.
- On the same browser profile, sign in as a fictional customer, view an issued ticket, sign out and switch accounts. Go offline and try Back, reload, the original private link and a mutable inventory route. Check storage and responses for private data without writing sensitive values to evidence. After reconnect inspect the original booking outcome and count actual mutations. One deliberately lost reply and a worker update must never cause an extra booking.
- Inspect the server HTML before client hydration and compare its public data with the rendered view. Warm caches, then withdraw visibility. Verify the next server read, the sitemap, canonicals and any structured ratings together. Include unknown coordinate and zero-review cases. Keep all pages and fixtures local, with no external indexing or public launch.

## Language selection and coverage

- Centralize user-facing strings in typed English/Sinhala/Tamil catalogs. Inventory every delivered public, customer, business and admin screen; include validation, server error presentation, accessible labels, notification templates and empty/loading states.
- Persist the selected locale safely and set the document language. A guest preference must work without registration; the verified customer setting can synchronize after sign-in without unexpectedly resetting a current choice. Do not put private account data in a public locale cookie.
- Missing keys use a predictable English fallback, never a raw internal identifier. Catalog checks catch missing/unused or placeholder-mismatched entries and invalid plural/interpolation usage. Untrusted user text stays escaped.
- Format LKR, dates and times consistently with actual Colombo values. Locale changes cannot alter stored timestamps, money parsing, selected slot identity or a request's idempotency. Screen-reader names convey the same price/time.
- Provide suitable font fallbacks and verify Sinhala/Tamil glyph rendering, wrapping and line height at 360px through 4K. Do not require a third-party network font to read controls.
- English remains usable throughout. Label translation coverage and human review status honestly in the release report. Generated translations are drafts; do not describe them as linguistically approved. Any untranslated critical booking or legal text has a named review gate.

## Installability and offline behavior

- Validate the actual manifest/icons/scope/start URL and provide appropriate install guidance with progressive enhancement. Unsupported automatic install prompts receive truthful browser guidance, not a broken button.
- Add a versioned service worker and useful static offline screen. Use an explicit cache allowlist for public static assets. Never cache authenticated HTML/API responses, tickets/manage/capability URLs, customer or portal data, OTPs, mutable availability, exports or POST responses.
- Query-bearing private routes and authorization-bearing requests must bypass cache. An offline account switch, logout or service-worker upgrade cannot reveal a previous user's data. Clear any session-specific client state using the accepted logout contract.
- Offline availability and bookings remain unavailable. Do not replay a queued hold, confirmation, payment record, cancellation or closure automatically on reconnect. Existing uncertain writes retain their accepted recovery identities; reconnect must check the actual outcome and current availability.
- Show a new-version notice and perform a safe update without discarding form state or firing an in-flight mutation twice. Old caches expire by version; a failed update retains a usable application. A force reload must not be the only recovery path.
- Static cached artwork cannot imply current inventory, real reviews or provider health.

## Search visibility and social sharing

- Generate server-rendered metadata, canonicals, public sitemap and robots rules from approved, published, active venue data. Align with the existing discovery routes and later WO10A dedicated venue completion; do not expose a fake venue page just to populate a sitemap.
- Hide private/customer/portal/manage/ticket/export URLs from sitemap and indexing. Private responses remain no-store regardless of crawler directives; robots is not access control.
- Structured data must match the visible page: actual name/address/coordinates, supported venue type, visible ratings/counts and current published offers. Omit unknown fields rather than fabricate them.
- Use stable canonical handling for filters/tracking parameters and locale alternatives only where actual localized pages exist. Avoid duplicate canonical loops and unintended redirects to attacker-controlled origins.
- Social cards use approved original assets and correct public URLs. Never place personal booking details or bearer links in social metadata.

## Required tests and evidence

Browser tests exercise install metadata, offline navigation, reconnect, service-worker first install/update/failure, two accounts/logout, capability URLs and uncertain write recovery. Inspect CacheStorage and responses directly to prove private content and mutable availability are absent; a screenshot alone is insufficient. Confirm no offline false booking or automatic duplicate POST.

Test all three locale choices, persistence and fallback; long translated strings and actual font glyphs; screen-reader labels, keyboard and axe. Keep translation correctness review separate from rendering tests.

Parse actual SSR HTML, structured data and sitemap for visible/pending/suspended/unpublished fixtures. Verify canonical behavior, excluded private routes and no fabricated ratings or offer data. Test cache headers at the HTTP boundary.

Record final-head CI, browser observations and reviewed captures in `ops/reports/V2-WO-09A.report.md` and `ops/evidence/S-06-localization/` (<=2,000,000 bytes), subject to the current approved evidence-publication policy. Update architecture, progress and the requirement trace. Privacy operations/exact legal text remain WO09B; complete venue/discovery UI remains WO10A.
