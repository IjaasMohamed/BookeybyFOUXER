# WO-08B · Local rehearsal

[Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/2dfef95b52c98cd2cc69c0aff8a30d6cd3e84d05) · [Report](../../reports/V2-WO-08B.report.md) · [Operations and scope](../../../docs/NOTIFICATIONS.md) · [Digests](SHA256SUMS)

## Reproduce

Use Node 24.22.3 and pnpm 11.25.0 with local dependencies and Chromium installed. Leave hosted and provider bindings unset. Each harness starts its own synthetic database and local services. No live benefits, gateway, external delivery or publication.

| Command | Sanitized output |
| --- | --- |
| `node --test tests/db/notifications.test.mjs` | [Two workers, separate users, two venues and two businesses](database.txt) |
| `pnpm test:db` | [Full database suite](suite.txt) |
| `pnpm build` then `BOOKEY_NOTIFICATIONS_CAPTURE=/tmp/bookey-review node --test --test-concurrency=1 tests/integration/notifications-{http,browser}.test.mjs` | [Production HTTP](http.txt) and [browser with focused axe](web.txt) |
| `pnpm test:booking-http` | [Booking HTTP](booking.txt) |
| `pnpm e2e` | [Mobile and desktop](e2e.txt) |
| `node --test --test-concurrency=1 tests/integration/{platform-access,platform-controls,customer}-browser.test.mjs` | [Earlier regression pass during development](regression.txt) |

The controlled booking clock starts at 2030-01-01 00:00 UTC. Its simulation visits 7 January, leases the original reminder at 03:35, rewinds for a permitted move and cancellation, then rechecks expiry at 03:36 and 08:05. Browser announcement visibility ends at 03:00 UTC on 7 January. Invoice issue uses the database clock. The separate settlement regression sets the billing date to 2031-02-01.

[Refund review correction](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/45#issuecomment-7796098555) · [Fixture](../../../tests/db/refund-review.mjs)

The booking ledger receives LKR 4,550. The move creates a LKR 2,250 review. Two previously leased copies suppress after settlement. Cancellation creates a LKR 2,300 review. Returning LKR 1,000 leaves LKR 1,300 on that same prompt. Recording the remainder removes it. Restricted staff still see booking changes. Replay creates two distinct review events total. The separate populated upgrade preserves the source rows.

## Region captures

Each screen uses keyboard input, reduced motion, overflow assertions and focused WCAG A/AA axe rules. Synthetic text, internal identifiers and case details are masked where sensitive. The captures are region screenshots from 360 × 800 and 1440 × 1000 viewports. No raw browser logs, sessions or attachments.

| Region | 360 dark | 360 light | Desktop dark | Desktop light |
| --- | --- | --- | --- | --- |
| Customer inbox | [View](customer-mobile-dark.webp) | [View](customer-mobile-light.webp) | [View](customer-desktop-dark.webp) | [View](customer-desktop-light.webp) |
| Claimant after move | [View](refund-customer-mobile-dark.webp) | [View](refund-customer-mobile-light.webp) | [View](refund-customer-desktop-dark.webp) | [View](refund-customer-desktop-light.webp) |
| Owner after partial return | [View](refund-owner-mobile-dark.webp) | [View](refund-owner-mobile-light.webp) | [View](refund-owner-desktop-dark.webp) | [View](refund-owner-desktop-light.webp) |
| Requester thread | [View](request-mobile-dark.webp) | [View](request-mobile-light.webp) | [View](request-desktop-dark.webp) | [View](request-desktop-light.webp) |
| Assigned Support | [View](assigned-mobile-dark.webp) | [View](assigned-mobile-light.webp) | [View](assigned-desktop-dark.webp) | [View](assigned-desktop-light.webp) |
| Business invoices | [View](business-mobile-dark.webp) | [View](business-mobile-light.webp) | [View](business-desktop-dark.webp) | [View](business-desktop-light.webp) |
| Observed failures | [View](health-mobile-dark.webp) | [View](health-mobile-light.webp) | [View](health-desktop-dark.webp) | [View](health-desktop-light.webp) |
| Spotlight preview | [View](editor-mobile-dark.webp) | [View](editor-mobile-light.webp) | [View](editor-desktop-dark.webp) | [View](editor-desktop-light.webp) |
| Public DEMO | [View](public-mobile-dark.webp) | [View](public-mobile-light.webp) | [View](public-desktop-dark.webp) | [View](public-desktop-light.webp) |
| Announcement window | [View](window-mobile-dark.webp) | [View](window-mobile-light.webp) | [View](window-desktop-dark.webp) | [View](window-desktop-light.webp) |

Run `sha256sum -c SHA256SUMS` inside this directory and `python3 scripts/check-evidence.py` at repository root.
