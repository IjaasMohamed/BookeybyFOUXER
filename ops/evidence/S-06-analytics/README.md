# WO-08A · Reconciliation evidence

[Application and tests](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/2e35c46f21f203345fa7f63fff92ca873589ab10) · [Dictionary](../../../docs/ANALYTICS.md) · [PostgreSQL](database.txt) · [Full database suite](suite.txt) · [HTTP](http.txt) · [Browser](browser.txt) · [SHA-256](SHA256SUMS)

## Original downloads

The [production browser](../../../tests/integration/analytics-browser.test.mjs) downloaded each file via the dashboard. It compared text from the saved bytes with the visible report, using Poppler for PDF. CSV files preserve the UTF-8 BOM and CRLF. Generation times can differ by request. These records are fictional.

| Selection | CSV | PDF | Visible and downloaded |
| --- | --- | --- | --- |
| Venue · 7–8 January 2030 | [CSV](owner.csv) | [PDF](owner.pdf) | LKR 10,200 booked, 300 collected, 200 returned, 100 net, 11.54% occupancy |
| Futsal · DEMO Court A | [CSV](filtered.csv) | [PDF](filtered.pdf) | Same bookings on one resource, 23.08% occupancy |
| Selected business · issue date | [CSV](selected.csv) | [PDF](selected.pdf) | LKR 3,500 issued, 3,000 net, 500 outstanding, 85.71% collection |

## Screen regions

Each image records an actual dashboard or changed region in a 360×800 or 1440×1000 viewport. Mobile comparison cards expose all four values. Wide tables scroll independently. Synthetic inputs only. Passwords and sensitive fields are masked. Each region passed axe WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags, document and region width checks, and reduced-motion checks. The journey uses keyboard activation. Public insight changes from approved to pending and back to approved, then the test revokes access to its source.

| State | 360 light | 360 dark | Desktop light | Desktop dark |
| --- | --- | --- | --- | --- |
| Owner | [View](owner-mobile-light.webp) | [View](owner-mobile-dark.webp) | [View](owner-desktop-light.webp) | [View](owner-desktop-dark.webp) |
| Hours | [View](hours-mobile-light.webp) | [View](hours-mobile-dark.webp) | [View](hours-desktop-light.webp) | [View](hours-desktop-dark.webp) |
| Filtered | [View](filtered-mobile-light.webp) | [View](filtered-mobile-dark.webp) | [View](filtered-desktop-light.webp) | [View](filtered-desktop-dark.webp) |
| Sparse | [View](sparse-mobile-light.webp) | [View](sparse-mobile-dark.webp) | [View](sparse-desktop-light.webp) | [View](sparse-desktop-dark.webp) |
| Failed | [View](failed-mobile-light.webp) | [View](failed-mobile-dark.webp) | [View](failed-desktop-light.webp) | [View](failed-desktop-dark.webp) |
| Platform | [View](platform-mobile-light.webp) | [View](platform-mobile-dark.webp) | [View](platform-desktop-light.webp) | [View](platform-desktop-dark.webp) |
| Selected | [View](selected-mobile-light.webp) | [View](selected-mobile-dark.webp) | [View](selected-desktop-light.webp) | [View](selected-desktop-dark.webp) |
| Finance | [View](finance-mobile-light.webp) | [View](finance-mobile-dark.webp) | [View](finance-desktop-light.webp) | [View](finance-desktop-dark.webp) |
| Approved | [View](approved-mobile-light.webp) | [View](approved-mobile-dark.webp) | [View](approved-desktop-light.webp) | [View](approved-desktop-dark.webp) |
| Pending | [View](pending-mobile-light.webp) | [View](pending-mobile-dark.webp) | [View](pending-desktop-light.webp) | [View](pending-desktop-dark.webp) |
| Unavailable | [View](unavailable-mobile-light.webp) | [View](unavailable-mobile-dark.webp) | [View](unavailable-desktop-light.webp) | [View](unavailable-desktop-dark.webp) |

## Replay in the pinned environment

Use local PostgreSQL and Poppler. The integration fixture sets its own loopback database and MockAuth bindings. The public data, identifiers and billing terms are synthetic.

```bash
unset NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
pnpm build
pnpm test
pnpm test:db
node --test tests/db/analytics.test.mjs
node --test tests/integration/analytics-http.test.mjs
BOOKEY_ANALYTICS_CAPTURE=/tmp/analytics-shots node --test tests/integration/analytics-browser.test.mjs
(cd ops/evidence/S-06-analytics && sha256sum -c SHA256SUMS)
```
