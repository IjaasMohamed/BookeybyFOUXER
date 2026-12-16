# WO-07B · Verified reviews and League evidence

[Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/73bb37acb01db8e26b1aa5cf4fd3e0ca125a9a02) · [Contract and ledger](../../../docs/REVIEWS_LEAGUE.md) · [Full DB counts](suite.txt) · [Focused PostgreSQL](database.txt) · [HTTP](http.txt) · [Browser](browser.txt) · [Checksums](SHA256SUMS)

## Reproduce locally

Use the [pinned environment](../../../docs/ENVIRONMENT.md) and disposable PostgreSQL without hosted bindings.

```bash
unset NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
pnpm build
pnpm test:db
node --test tests/db/reviews-league.test.mjs
node --test tests/integration/reviews-league-http.test.mjs
BOOKEY_LEAGUE_CAPTURE=/tmp/league-shots node --test tests/integration/reviews-league-browser.test.mjs
(cd ops/evidence/S-06-reviews-league && sha256sum -c SHA256SUMS)
```

The [production Chromium test](../../../tests/integration/reviews-league-browser.test.mjs) uses synthetic bookings, loopback MockAuth and MockCustomerMail. A fixture creates the confirmed visit. The signed-in owner's browser sends check-in and completion through the desk endpoint. The customer follows the private ticket link, claims the visit and earns Silver. The first submission commits before its response is dropped. Resubmitting reuses the operation. The super admin approves and the venue replies. A foreign owner has no reply control. The original moderator sees a version conflict, reloads, records a no-show correction and the public review disappears. The account returns to Bronze.

Each WebP records the affected region in a 360×800 or 1440×1000 viewport. Inputs for private reasons and sensitive fields are masked. Dates, fixture identifiers and checksums may vary on replay. All 60 regions passed axe WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags and viewport fit checks with reduced motion. Keyboard activation and focus checks run in the journey. These are region checks. The full-site suite is separate.

| State | 360 light | 360 dark | Desktop light | Desktop dark |
| --- | --- | --- | --- | --- |
| Disabled | [View](disabled-mobile-light.webp) | [View](disabled-mobile-dark.webp) | [View](disabled-desktop-light.webp) | [View](disabled-desktop-dark.webp) |
| Empty | [View](empty-mobile-light.webp) | [View](empty-mobile-dark.webp) | [View](empty-desktop-light.webp) | [View](empty-desktop-dark.webp) |
| Settings | [View](settings-mobile-light.webp) | [View](settings-mobile-dark.webp) | [View](settings-desktop-light.webp) | [View](settings-desktop-dark.webp) |
| Silver | [View](silver-mobile-light.webp) | [View](silver-mobile-dark.webp) | [View](silver-desktop-light.webp) | [View](silver-desktop-dark.webp) |
| Unreviewed | [View](unreviewed-mobile-light.webp) | [View](unreviewed-mobile-dark.webp) | [View](unreviewed-desktop-light.webp) | [View](unreviewed-desktop-dark.webp) |
| Compose | [View](compose-mobile-light.webp) | [View](compose-mobile-dark.webp) | [View](compose-desktop-light.webp) | [View](compose-desktop-dark.webp) |
| Interrupted | [View](interrupted-mobile-light.webp) | [View](interrupted-mobile-dark.webp) | [View](interrupted-desktop-light.webp) | [View](interrupted-desktop-dark.webp) |
| Pending | [View](pending-mobile-light.webp) | [View](pending-mobile-dark.webp) | [View](pending-desktop-light.webp) | [View](pending-desktop-dark.webp) |
| Public empty | [View](public-empty-mobile-light.webp) | [View](public-empty-mobile-dark.webp) | [View](public-empty-desktop-light.webp) | [View](public-empty-desktop-dark.webp) |
| Moderation | [View](moderation-mobile-light.webp) | [View](moderation-mobile-dark.webp) | [View](moderation-desktop-light.webp) | [View](moderation-desktop-dark.webp) |
| Reply | [View](reply-mobile-light.webp) | [View](reply-mobile-dark.webp) | [View](reply-desktop-light.webp) | [View](reply-desktop-dark.webp) |
| Public | [View](public-mobile-light.webp) | [View](public-mobile-dark.webp) | [View](public-desktop-light.webp) | [View](public-desktop-dark.webp) |
| Visits | [View](visits-mobile-light.webp) | [View](visits-mobile-dark.webp) | [View](visits-desktop-light.webp) | [View](visits-desktop-dark.webp) |
| Correction | [View](correction-mobile-light.webp) | [View](correction-mobile-dark.webp) | [View](correction-desktop-light.webp) | [View](correction-desktop-dark.webp) |
| Reversal | [View](reversal-mobile-light.webp) | [View](reversal-mobile-dark.webp) | [View](reversal-desktop-light.webp) | [View](reversal-desktop-dark.webp) |
