# WO-08C · Local production evidence

[Application source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/c91e07a0ef4bbf20bf328fc2c9e9407eb26623cf) · [Report](../../reports/V2-WO-08C.report.md) · [Timing and focus replay](../../../docs/MOTION.md#replay)

## Results and replay

Use Node 24.22.3 and pnpm 11.25.0 with Chromium installed. Leave hosted and provider settings unset. Each browser harness starts a local production server, disposable PostgreSQL and loopback MockAuth. No screenshot includes a session, reference, private ticket or OTP. Output excerpts stop at 20 lines per invocation.

| Command | Evidence |
| --- | --- |
| `pnpm lint`, `pnpm build && pnpm typecheck`, `pnpm test` | [Lint](lint.txt), [build and typecheck](build.txt), [unit summary](vitest.txt) |
| `pnpm test:db`, `pnpm test:booking-http`, `pnpm e2e` | [Database](database.txt), [booking HTTP](http.txt), [Playwright](e2e.txt) |
| `BOOKEY_MOTION_CAPTURE=/tmp/motion node --test tests/integration/motion-browser.test.mjs` | [Test tail](motion.txt) and [browser observations](observations.txt) |
| `node scripts/profile-motion.mjs` | [Main](profileBase.jsonl) and [candidate](profileAfter.jsonl), dark theme, both preferences |
| `node scripts/profile-motion.mjs --lead` | [Main](leadBase.jsonl) and [candidate](leadAfter.jsonl), light theme, signed-in login reload |
| `node scripts/profile-motion.mjs --scores` | [Main](scoresBase.jsonl) and [candidate](scoresAfter.jsonl), supplemental mobile scores with fresh contexts |
| `pnpm perf` | [Main](main-perf.txt) and [candidate](perf.txt), existing home and DEMO search budgets |

## Comparison method

Main `4cb141d068fda8f82d93bbeb2a74708b5c5b837a` and candidate `c91e07a0ef4bbf20bf328fc2c9e9407eb26623cf`. The original dark main header in [profileBase.jsonl](profileBase.jsonl) records revision, browser, network, viewport and CPU. Dark theme, default DPR 1 and the `/business` calendar path are method notes from the original probe, absent from that header. Route keys appear in the trial rows. The matched runs below retain their original revision metadata. Reuse the same [production probe](../../../scripts/profile-motion.mjs) from outside the checkout for the older revision. Run each group separately. Set the synthetic Colombo court to futsal explicitly. Seed one confirmed reservation at 08:00 on 7 January 2030 Colombo time and reset the SQL clock to 1 January UTC. Use the same signed-in synthetic owner role on the calendar. The profile tests never change the booking.

- Three independent 360 × 800 Chromium contexts per route and preference, mobile touch, 4× CPU slowdown, 150 ms latency, 204,800 B/s down, cache disabled. Dark uses DPR 1 with 93,750 B/s up. Light uses DPR 2 and 102,400 B/s up with no reduced motion. The light calendar selects the venue before a real reload. The checkbox is set at DOM ready. Neither profile uses a hosted venue.
- Each six-second window starts at navigation. Count distinct local CDP request IDs and completed encoded transfer bytes, with scripts a subset. LCP and the maximum non-input layout shift session use PerformanceObserver. Each shift includes affected node types where available. Browser values are lab samples.
- Input is the first DOM input event after navigation commit, using the first enabled field. Result is the probe’s observation of the expected DOM. Verify the field still holds the entered value after six seconds. These times include loading and automation polling. Use them as lab timings only. INP was not measured.
- Discovery loads `/search?destination=Colombo&sport=futsal`, edits the destination to Galle and verifies the existing result still offers Choose a slot. No new search is submitted. Booking opens `/reserve?resource=<synthetic court>`, enters the date and submits Find available times with Enter. The start selector must appear. The owner opens `/business` or reloads `/business/login`, enters the same date and sees its resource timetable.
- The supplemental Lighthouse runs use the locked mobile settings and a fresh browser context with only the local owner cookie for the calendar. The script checks the intended DOM and discards raw audits. They measure navigation without the input exercise. Medians are calculated independently for each metric.

An intermediate [shift probe](shift-check.jsonl) on `9d546c5` recorded affected element classes and rectangles after the footer fix. The anonymous date text bounds are inside the stable input rectangle. Desk tools occupied the bottom 58 px before the timetable arrived. The [subsequent correction](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/c91e07a0ef4bbf20bf328fc2c9e9407eb26623cf) reserves space during this read and exercises both modes with the response held.

## Portable score replay

[Review request](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7797811563) · [Corrected probe `2a9208aee477fb4a00ccf3ea2bfc63ceb197479e`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/2a9208aee477fb4a00ccf3ea2bfc63ceb197479e) · [Separate Linux run](scoresReplay.jsonl)

Only the two dynamic imports changed. The probe now converts the resolved Lighthouse and Puppeteer paths to file URLs. The application build is unchanged from `c91e07a`. Run `pnpm build` then `node scripts/profile-motion.mjs --scores` from the repository root. Keep the default trial counts, settings and thresholds. The new sample is separate from the historical comparison. Node 24.22.3 on Linux round-tripped two simulated drive paths containing spaces. Native Windows execution is NOT RUN here.

## Region captures

Still images show final content. [Browser observations](observations.txt) record live timing. All four regions also passed fit and focused axe checks at 768 × 1024 and 3840 × 2160.

| Surface | 360 × 800 dark | 360 × 800 light | 1440 × 1000 dark | 1440 × 1000 light |
| --- | --- | --- | --- | --- |
| Futsal result | [View](discovery-mobile-dark.webp) | [View](discovery-mobile-light.webp) | [View](discovery-desktop-dark.webp) | [View](discovery-desktop-light.webp) |
| Swimming venue | [View](venue-mobile-dark.webp) | [View](venue-mobile-light.webp) | [View](venue-desktop-dark.webp) | [View](venue-desktop-light.webp) |
| Two bookings | [View](calendar-mobile-dark.webp) | [View](calendar-mobile-light.webp) | [View](calendar-desktop-dark.webp) | [View](calendar-desktop-light.webp) |
| Fictional Silver | [View](league-mobile-dark.webp) | [View](league-mobile-light.webp) | [View](league-desktop-dark.webp) | [View](league-desktop-light.webp) |

Verify from this folder with `sha256sum -c SHA256SUMS`.
