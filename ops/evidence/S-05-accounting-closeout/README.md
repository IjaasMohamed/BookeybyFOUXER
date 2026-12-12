# Owner workspace during grace

[Application `31531c43a2470deb84c6059a8a18bc03ff059e92`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/31531c43a2470deb84c6059a8a18bc03ff059e92) · [Reconciliation](../../reports/V2-WO-06A.report.md) · [Checksums](SHA256SUMS)

North has LKR 500 overdue and LKR 3,200 outstanding on the next invoice. The statement is closed. The screenshots show the notice region in the production build on loopback. Only the contact values are masked. The test checked the four destinations in memory before capture, without following the links.

| Viewport | Light | Dark |
| --- | --- | --- |
| 360 × 800 | [Mobile](mobile-light.jpg) | [Mobile](mobile-dark.jpg) |
| 1440 × 1000 | [Desktop](desktop-light.jpg) | [Desktop](desktop-dark.jpg) |

Run `pnpm build && BOOKEY_ACCOUNTING_CAPTURE=/tmp/accounting-notice node --test tests/integration/accounting-closeout-browser.test.mjs` from the repository root. The synthetic billing months are fixed. The due date follows the real Colombo issue day. The disposable database evaluates the statement one day after the first due date. Each viewport and theme passed the focused axe scan before masking.
