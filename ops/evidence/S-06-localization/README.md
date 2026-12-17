# WO-09A · Local production evidence

[Source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/efbb83ab929c07b5ec7681957571dd212d7f41f5) · [Report](../../reports/V2-WO-09A.report.md) · [Trace](../../../docs/LOCALIZATION.md) · [Integrity](SHA256SUMS)

## Replay

Use the [pinned environment](../../../docs/ENVIRONMENT.md) with hosted keys, public origin and delivery settings unset. The test harness supplies disposable PostgreSQL, MockAuth, a local mailbox and a loopback transport. No data from the hosted project is needed.

| Command | Local evidence |
| --- | --- |
| `node scripts/check-copy.mjs`, `pnpm lint`, `pnpm test` | [Inventory](copy.txt), [lint](lint.txt), [unit](unit.txt) |
| `pnpm test:db`, `pnpm build && pnpm typecheck`, `pnpm test:booking-http` | [Database](db.txt), [build](build.txt), [HTTP](http.txt) |
| `BOOKEY_LOCALIZATION_CAPTURE=/tmp/bookey-language node --test --test-concurrency=1 tests/integration/localization-*.test.mjs` | [Browser and server](browser.txt), [capture metadata](captures.json) |
| `node --test tests/integration/customer-browser.test.mjs`, `node --test tests/integration/motion-browser.test.mjs` | [Customer](customer.txt), [motion](motion.txt) |
| `pnpm e2e`, `pnpm perf` | [Playwright](e2e.txt), [mobile Lighthouse](perf.txt) |

The [first submission](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/50007451146) failed in calendar navigation. Reproduced locally on both layouts. After the sign-out correction, `node --test tests/integration/calendar-browser.test.mjs` [passed both](calendar.txt). The two-tab test cleared both sessions without reloading the sender. Build, typecheck, lint, Vitest, copy, calendar and WO-09A tests were rerun locally. Other local tails are from `3c7b89dd388ed66b842934b976bfacf110d0dd06`. The new 26 captures exactly match the reviewed bytes.

## Capture review

26 local WebP regions, 341,324 bytes. The [Owner publication rule](../../owner/OWNER_DECISIONS.md) keeps image payloads out of Git. CI regenerates the masked regions in the seven-day browser-report artifact under localization. Its browser revision and rendering can differ from the local hashes. Inspect the images with the matching run. Check repository files using `sha256sum -c SHA256SUMS` here.

- At 360 px in dark and 1440 px in light, English, Sinhala and Tamil calendar totals, refund text and confirmation wrapped without overlapping amounts. The mobile calendar switched to one column in Sinhala and Tamil. LKR 2,250.00 was visible in the refund notice. QR and reference regions were masked before capture. All records were fictional.
- The language control, installation guidance, update notice and offline page were inspected at 360 and 1440 px. The offline page gives reconnect instructions in all three scripts. No venue availability appears there.
- The language tests check 36 region/viewport combinations at 360, 768, 1440 and 3840 px, including 18 targeted axe runs. Chromium reported custom fonts with actual glyphs for both local scripts. Human language approval and physical device testing remain outstanding.

## Recovery and visibility

After a committed hold, the proxy dropped the response body. An explicit worker upgrade and language changes preserved the original code, selection and operation key. Reconnect alone issued no hold. Explicit retry used the same identity. One confirmation, one reservation and one account claim remained. A subsequent incomplete worker version failed while the active shell stayed usable.

The harness compared all six cached payloads byte-for-byte with anonymous originals. Offline Back, reload, account, capability, inventory and portal paths exposed only the static document. A separate browser client bypassed the worker and could not load the private pages offline. The SQL fixture and response checks cover listings with no reviews or coordinates, three approved reviews, two public units, status transitions and a moderation hold after warm reads.
