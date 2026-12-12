# Platform access evidence

[Implementation b7088c4](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b7088c4ef54ba301c8a3f5f4e374d379d7b502db) · [Report](../../reports/V2-WO-06B-2.report.md) · [Operations](../../../docs/PLATFORM_ACCESS.md) · [Checksums](SHA256SUMS)

| Region | 360 × 800 light | 360 × 800 dark | 1440 × 1000 light | 1440 × 1000 dark |
| --- | --- | --- | --- | --- |
| Super Admin assignment | [mobile-light](roles-mobile-light.jpg) | [mobile-dark](roles-mobile-dark.jpg) | [desktop-light](roles-desktop-light.jpg) | [desktop-dark](roles-desktop-dark.jpg) |
| Finance invoice desk | [mobile-light](finance-mobile-light.jpg) | [mobile-dark](finance-mobile-dark.jpg) | [desktop-light](finance-desktop-light.jpg) | [desktop-dark](finance-desktop-dark.jpg) |
| Assigned Support case | [mobile-light](support-mobile-light.jpg) | [mobile-dark](support-mobile-dark.jpg) | [desktop-light](support-desktop-light.jpg) | [desktop-dark](support-desktop-dark.jpg) |
| Read-only business calendar | [mobile-light](view-mobile-light.jpg) | [mobile-dark](view-mobile-dark.jpg) | [desktop-light](view-desktop-light.jpg) | [desktop-dark](view-desktop-dark.jpg) |

The [browser test](../../../tests/integration/platform-access-browser.test.mjs) captured rendered regions with reduced motion and keyboard activation in the production build. Viewport sizes describe the window. Each JPEG covers the region, including content below the fold. The assignment form was empty. The case reason and phone were masked at capture. All businesses, transactions, users and bookings were fictional.

Each region fit both widths. All 16 focused axe scans returned zero violations under the selected WCAG tags. The role and assignment tests used independent signed sessions, a local Mock Auth endpoint and disposable PostgreSQL. No live access or provider proof is implied.

Reproduce after `pnpm build` with `BOOKEY_PLATFORM_CAPTURE=/tmp/bookey-platform node --test tests/integration/platform-access-browser.test.mjs`. Verify the submitted images here with `sha256sum -c SHA256SUMS`.
