# Platform access evidence

[View correction 230c09f](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/230c09f6290ba0275e5d13d26b144378a9930c2c) · [Implementation b7088c4](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b7088c4ef54ba301c8a3f5f4e374d379d7b502db) · [Report](../../reports/V2-WO-06B-2.report.md) · [Operations](../../../docs/PLATFORM_ACCESS.md) · [Checksums](SHA256SUMS)

| Region | 360 × 800 light | 360 × 800 dark | 1440 × 1000 light | 1440 × 1000 dark |
| --- | --- | --- | --- | --- |
| Super Admin assignment | [mobile-light](roles-mobile-light.jpg) | [mobile-dark](roles-mobile-dark.jpg) | [desktop-light](roles-desktop-light.jpg) | [desktop-dark](roles-desktop-dark.jpg) |
| Finance invoice desk | [mobile-light](finance-mobile-light.jpg) | [mobile-dark](finance-mobile-dark.jpg) | [desktop-light](finance-desktop-light.jpg) | [desktop-dark](finance-desktop-dark.jpg) |
| Assigned Support case | [mobile-light](support-mobile-light.jpg) | [mobile-dark](support-mobile-dark.jpg) | [desktop-light](support-desktop-light.jpg) | [desktop-dark](support-desktop-dark.jpg) |
| Read-only business calendar | [mobile-light](view-mobile-light.jpg) | [mobile-dark](view-mobile-dark.jpg) | [desktop-light](view-desktop-light.jpg) | [desktop-dark](view-desktop-dark.jpg) |
| South after a session switch | [mobile-light](switched-mobile-light.jpg) | [mobile-dark](switched-mobile-dark.jpg) | [desktop-light](switched-desktop-light.jpg) | [desktop-dark](switched-desktop-dark.jpg) |
| South during calendar failure | [mobile-light](unavailable-mobile-light.jpg) | [mobile-dark](unavailable-mobile-dark.jpg) | [desktop-light](unavailable-desktop-light.jpg) | [desktop-dark](unavailable-desktop-dark.jpg) |

The [browser test](../../../tests/integration/platform-access-browser.test.mjs) captured rendered regions with reduced motion and keyboard activation in the production build. Viewport sizes describe the window. Each JPEG covers the region, including content below the fold. The assignment form was empty. The case reason and phone were masked at capture. All businesses, transactions, users and bookings were fictional.

Each region fit both widths. All 24 focused axe scans returned zero violations under the selected WCAG tags. The role and assignment tests used independent signed sessions, a local Mock Auth endpoint and disposable PostgreSQL. No live access or provider proof is implied.

The last three rows come from the correction run. Two signed sessions opened North. The second signed out and back in, exited North and opened South between refreshes. The test held back the South calendar and verified that the original tab had already removed North’s venue and booking. A replay of North’s exit returned 403. Reloading with only `businessView` returning 503 kept the target and Exit available. Enter activated Exit while the failure was still in place. All four platform events matched the original administrator, the two target businesses and four corresponding audit records.

Reproduce after `pnpm build` with `BOOKEY_PLATFORM_CAPTURE=/tmp/bookey-platform node --test tests/integration/platform-access-browser.test.mjs`. Verify the submitted images here with `sha256sum -c SHA256SUMS`.
