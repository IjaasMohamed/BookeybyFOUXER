# WO-09A · Language, offline access and search visibility

[Work order](../ops/sprints/V2-WO-09A.md) · [Copy by file](COPY_INVENTORY.md) · [English index](../src/i18n/english.json) · [Drafts](../src/i18n/drafts.json)

## Requirement trace

| Journey | What is covered | Check or review boundary |
| --- | --- | --- |
| Header, footer, landing, search, filters and venue | Guest language control, navigation, labels, counts, no results, missing venue, closures, contact and About | Cookie reload and keyboard. Names, addresses, sport catalogue and editorial content remain as supplied. Error boundaries and static 500 retain English support. |
| Reserve, ticket and manage | Selected Colombo start, counts, hold timer, OTP, confirmation, QR name, receipt, move quote, cancellation, errors | Lost response across an upgrade. Amounts remain integer minor units and use the established LKR formatter. Localized date display never feeds the booking payload. |
| Customer | Access, verification, history, claims, favourites, reviews, League, privacy and profile | Profile choice applies on request. Logout resets to guest language and removes private session data. Profile edits do not change the guest cookie. |
| Business | Login, access, setup, configuration, calendar, booking drawer, manual booking, closure, payment, analytics, settlement and staff | Keyboard and real local glyphs on calendar totals and refund review. Detailed policy, form and accounting copy includes English fallback. |
| FOUXER | Login, registration and handover, access, moderation, pricing, billing, support, reports and controls | Registration heading and navigation names checked in all scripts. Printed invoices and exports retain their original wording. |
| Shared components | Form fields and controls, headings, dialogs, accessible names, validation, loaders, errors, inbox, notification and refund templates | The scan includes shared libraries, API strings, SQL templates and delivery worker. Translation applies at presentation. Persisted notices, free text and provider bodies are unchanged. |
| Offline and recovery | Manifest, local fonts and icons, multilingual offline page, update notice, private client teardown | [Production Chrome replay](../tests/integration/localization-browser.test.mjs) compares every cached body with its anonymous original, bypasses the worker separately and counts ledger writes. |
| Discovery and social | One visible resource per non-demo venue, robots, social metadata, address, known coordinates and approved ratings | [Server HTML replay](../tests/integration/localization-index.test.mjs) and [gateway privileges](../tests/db/public-index.test.mjs). Filters, private paths, hidden records and unknown origins have no listing canonical. No invented offers or alternate languages. |

## Catalogue maintenance

English source phrases are the key and fallback. The [scanner](../scripts/check-copy.mjs) reads JSX text, attributes and candidate literals. Run `node scripts/check-copy.mjs --write` after editing source, inspect the diff and run `node scripts/check-copy.mjs`. CI compares both generated files and checks used pairs, script ranges, numeric templates and matching placeholders. This inventory includes constants and fragments. It cannot infer every sentence assembled at runtime.

The separate [required render list](../scripts/required-copy.json) pins 350 JSX uses and 41 feedback sites by source file. The AST check accepts typed labels, translated expressions and shared forms. It does not use a matching constant as evidence of rendering. Normal regeneration leaves the render list untouched. Use `node scripts/check-copy.mjs --record-bindings` only after reviewing intended UI changes. Six in-memory mutations exercise missing pairs and bypasses for OTP reissue, session retry and venue withdrawal.

Use `Required` for mandatory static text, `Copy` for typed fallback text, `useWords` for known labels, `Feedback` for server messages and numeric helpers for counts and clocks. Unknown error codes get a readable fallback. Text stays escaped. Never look up user-submitted content as a translation. Extend the SI/TA pairs together. English fallback spans mark their language where the component can supply markup. Use original values for money, dates, control options and request keys.

Both Noto families are local WOFF conversions of the installed regular fonts. [License](../public/fonts/OFL.txt). Chromium's platform-font inspection checks actual rendered glyphs.

**Human review NOT RUN.** The 400 Sinhala and Tamil pairs are generated drafts. The 1,590 English candidates across 112 files are a review inventory, not a sentence-level coverage percentage. English remains the reference. Before a localized launch, the Owner must obtain native-speaker review of booking and cancellation terms, authentication, pricing, refund and consent language, accessibility labels and notification wording. Owner/legal approval of exact texts remains WO-09B.

**Residual English.** 1,190 candidates have no pair. These include detailed terms and explanations, configuration and reporting labels, provider and delivery templates, static support pages, exports, and constants. Names and user content are preserved. Generated [per-file counts](COPY_INVENTORY.md) and the English index describe vocabulary. Runtime error and retry checks cover missing venue, OTP reissue, paused session and business/admin sign-in. They do not certify every dynamic server error.

## Operating boundaries

Enable the offline page from the install disclosure. Bump the worker version whenever the fixed asset set or worker changes. Activation needs no reload. A failed install retains the active version. No background mutation queue exists. An open picker hides stale slots on disconnect and refreshes on reconnect. An uncertain request keeps its original key for deliberate retry. A peer account change synchronously replaces the reservation form, invalidates old completions and clears draft storage. A settled anonymous hold has already removed contact fields. It keeps the existing explicit confirmation choice guard. A mere network transition, token recheck or shell update does not dispatch an identity change. Explicitly saved guest links remain bearer capabilities online.

Leave `BOOKEY_PUBLIC_ORIGIN` unset until release approval. Local tests supply a loopback origin. Production accepts a bare HTTPS origin and ignores forwarded hosts. Search visibility is calculated on each request, with only request-local deduplication. The sitemap requires revalidation. Public profile completeness and broader discovery follow in WO-10A.
