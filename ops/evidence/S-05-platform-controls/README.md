# Platform controls evidence

[Application ac85372](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/ac8537232afcffbf181bcb606a5b0edc5a957762) · [Report](../../reports/V2-WO-06B-3.report.md) · [Operation map](../../../docs/PLATFORM_CONTROLS.md) · [Redacted CSV](audit-redacted.csv) · [Checksums](SHA256SUMS)

| Portal region | 360 × 800 light | 360 × 800 dark | 1440 × 1000 light | 1440 × 1000 dark |
| --- | --- | --- | --- | --- |
| Listing hold after retry | [mobile-light](moderation-mobile-light.jpg) | [mobile-dark](moderation-mobile-dark.jpg) | [desktop-light](moderation-desktop-light.jpg) | [desktop-dark](moderation-desktop-dark.jpg) |
| Saved private draft | [mobile-light](preview-mobile-light.jpg) | [mobile-dark](preview-mobile-dark.jpg) | [desktop-light](preview-desktop-light.jpg) | [desktop-dark](preview-desktop-dark.jpg) |
| Enabled calendar shortcut | [mobile-light](feature-mobile-light.jpg) | [mobile-dark](feature-mobile-dark.jpg) | [desktop-light](feature-desktop-light.jpg) | [desktop-dark](feature-desktop-dark.jpg) |
| Eligible business workspace | [mobile-light](recipient-mobile-light.jpg) | [mobile-dark](recipient-mobile-dark.jpg) | [desktop-light](recipient-desktop-light.jpg) | [desktop-dark](recipient-desktop-dark.jpg) |
| Truncated business audit | [mobile-light](audit-mobile-light.jpg) | [mobile-dark](audit-mobile-dark.jpg) | [desktop-light](audit-desktop-light.jpg) | [desktop-dark](audit-desktop-dark.jpg) |

The [production browser journey](../../../tests/integration/platform-controls-browser.test.mjs) used only disposable PostgreSQL, loopback Mock Auth and a local MockMailbox. It exercised keyboard activation, reduced motion, light and dark themes. Each JPEG covers a rendered region at the indicated viewport, including content below the fold. Actor and correlation fields were masked in the captures. All 20 focused axe scans returned zero tagged violations.

The administrator’s hold committed before Playwright dropped its reply. Retrying returned the same revision. Search kept the sibling and foreign venue visible. Direct availability was empty and a verified booking attempt returned 404. Release restored the listing and the next hold returned 201. A concurrent pair on the sibling returned one 200 and one 409. Replaying the prior decision after release kept the second revision.

Two businesses had open workspaces. Only the audience received the published announcement and the enabled link. The browser followed the link to the existing calendar and observed both changes withdrawn. The download contained a header and ten rows in the same order as the reviewed window. The sample replaces UUIDs with consistent aliases and normalizes line endings. “Credentials issued” is a historical event label. No credential or free-text reason is included.

Reproduce after `pnpm build` with `BOOKEY_CONTROLS_CAPTURE=/tmp/controls-review node --test tests/integration/platform-controls-browser.test.mjs`. Check the submitted files from this directory with `sha256sum -c SHA256SUMS`.
