# Business staff access

[Implementation 78d9e48](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/78d9e485ba79a32446af0b17ac6d74111ee1f4cb) · [Report](../../reports/V2-WO-06B-1.report.md) · [Checksums](SHA256SUMS)

| Region | 360 × 800 light | 360 × 800 dark | 1440 × 1000 light | 1440 × 1000 dark |
| --- | --- | --- | --- | --- |
| Owner assignment form | [mobile-light](invite-mobile-light.jpg) | [mobile-dark](invite-mobile-dark.jpg) | [desktop-light](invite-desktop-light.jpg) | [desktop-dark](invite-desktop-dark.jpg) |
| Staff role at selected venue | [mobile-light](manager-mobile-light.jpg) | [mobile-dark](manager-mobile-dark.jpg) | [desktop-light](manager-desktop-light.jpg) | [desktop-dark](manager-desktop-dark.jpg) |
| Paused workspace | [mobile-light](paused-mobile-light.jpg) | [mobile-dark](paused-mobile-dark.jpg) | [desktop-light](paused-desktop-light.jpg) | [desktop-dark](paused-desktop-dark.jpg) |

Run `pnpm build && BOOKEY_ACCESS_CAPTURE=/tmp/biz-screens node --test tests/integration/business-access-browser.test.mjs` from the repo root. The production build runs on loopback with disposable PostgreSQL and Mock Auth. Each image shows only the named region. The form is empty before invitation. Support links are masked on the paused view. No credentials or private files were captured. Reduced motion was enabled. Each region passed tagged axe checks in both layouts and themes before masking.

[Review corrections and disposable Realtime results](revocation.md) carry the twelve reviewed captures forward.
