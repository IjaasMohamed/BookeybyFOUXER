# WO-09B evidence

[Tested source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/5daea516d55f577d89e1e2003b95249e13e8ae0f) · [Report](../../reports/V2-WO-09B.report.md) · [Data inventory](../../../docs/PRIVACY.md) · [Hashes](SHA256SUMS)

## Replay

Use Node 24.22.3, pnpm 11.25.0, a disposable local database and no hosted bindings. The installed system Chromium was selected through `scripts/chromium.mjs`. The portal regression used local zbarimg. Run from the repository root.

| Command | Output |
| --- | --- |
| `pnpm install --frozen-lockfile --store-dir .cache/pnpm-store`, `pnpm build`, `pnpm typecheck` on [isolated patch](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/b2ea736018bb219f5f6afec57a3fe1db5e77b4f4) | [Installation](install.txt) · [Build](secbuild.txt) |
| `node --test --test-concurrency=1 tests/integration/{localization-*,customer-*,portal-browser,analytics-http,configuration-browser}.test.mjs` | [23 patch regressions](secure.txt) |
| `pnpm lint`, `node scripts/check-copy.mjs`, `pnpm build`, `pnpm typecheck` | [Lint](lint.txt) · [Copy](copy.txt) · [Build](build.txt) · [Types](typesend.txt) |
| `pnpm test`, `pnpm test:db`, `node --test tests/db/privacy.test.mjs` | [Coverage](unit.txt) · [PostgreSQL](db.txt) · [Focused reconciliation](db3.txt) |
| `pnpm test:booking-http`, `pnpm e2e`, `pnpm perf` | [HTTP](http.txt) · [Browser](e2e.txt) · [Lighthouse](perf.txt) |
| `node --test --test-concurrency=1 tests/integration/{privacy-http,customer-http,notifications-http}.test.mjs` | [Scoped files and notices](finalhttp.txt) |
| `node --test --test-concurrency=1 tests/integration/localization-*.test.mjs`, `node --test tests/integration/customer-browser.test.mjs` | [Offline and identity switch](offline.txt) · [Customer](customer.txt) |
| `BOOKEY_PRIVACY_CAPTURE=/tmp/bookey-private node --test tests/integration/privacy-browser.test.mjs` | [Actual saved file and journey](browser.txt) · [60 capture records](captures.json) |

## Evidence boundaries

- Outputs are short sanitized tails. Random fixture IDs and dates make fresh file and image digests differ. The HTTP and browser digests refer to separate cases. The HTTP test checks one customer's booking against a second business, excludes the staff sentinel and checks the actual attachment headers. The browser reads its downloaded JSON and verifies the corrected name and withdrawn choice before discarding the file.
- Local capture review covered all 60 masked WebPs as five contact sheets. Admin draft, legal, guest export, account choices and review queue each have 12 combinations. Native language quality remains unreviewed. The [workflow](../../../.github/workflows/bookey.yml) regenerates masked private panels in the seven-day browser artifact. No captures or raw downloads in Git under the [Owner boundary](../../owner/OWNER_DECISIONS.md).
- The database test checks the financial snapshot after cancellation, partial return, repeated return, settlement, forced failure and concurrent retry. The original obligation equals the collection on this full cancellation. Balances are LKR minor units. The sole pending review clears only on settlement. Application session and download denials are separate from provider erasure.
- Verify with `sha256sum -c SHA256SUMS` inside this directory. Run `python3 scripts/check-evidence.py` at repository root.

## First review

Corrected source [`492a3112c2bcd2d1034d5780ff29668fb7bd0052`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/492a3112c2bcd2d1034d5780ff29668fb7bd0052). The initial 60 captures retain their original source. The correction changes the terms conflict state on the existing checkout.

| Command | Output |
| --- | --- |
| `pnpm lint`, `node scripts/check-copy.mjs`, `pnpm test`, `pnpm build`, `pnpm typecheck` | [Lint](rlint.txt) · [Copy](rcopy.txt) · [Unit](runit.txt) · [Build](rbuild.txt) · [Types](rtypes.txt) |
| `node --test tests/integration/privacy-terms.test.mjs` | [Five conflict and recovery journeys](rterms.txt) |
| `node --test --test-concurrency=1 tests/db/privacy.test.mjs tests/integration/privacy-http.test.mjs tests/integration/customer-http.test.mjs` | [18 database and HTTP checks](rchecks.txt) |
| `node --test --test-concurrency=1 tests/integration/localization-*.test.mjs` | [Five language and offline checks](roffline.txt) |
