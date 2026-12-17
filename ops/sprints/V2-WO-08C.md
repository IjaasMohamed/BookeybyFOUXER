# WO-08C · Measured sport motion and interface polish

**ACCEPTED.** Submitted `85f1c1520f37e852d386b93c85b0e72ba9a8ad43`, integrated main `3ed805ae24b40d5569012305502d257eb60a2641`. [Verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7798391003) · [Merged review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/47#issuecomment-7798796178) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49996276142) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49999249243) · [Report](../reports/V2-WO-08C.report.md) · [Parent scope](V2-WO-08.md) · [Owner directive §5.9, 6.8, 7](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Add the requested sport identity and calm feedback while preserving clear booking decisions, fast input and the original Bookey brand. Reuse `src/hooks/use-bookey-motion.ts`, `src/components/motion-features.ts`, existing press feedback, tokens and the installed Motion library. A new animation or 3D dependency needs a measured purpose; decorative complexity is not a requirement.

## One Developer, three connected parts

1. Map the ten entries in the [current sport catalogue](../../src/data/sports.json) to original effects and useful static presentations. Show the chosen activity on discovery and venue pages. Missing optional assets and a new catalogue value must preserve the action and text.
2. Connect operational feedback to real state transitions. Use the [existing preference hook](../../src/hooks/use-bookey-motion.ts) and [motion boundary](../../src/components/motion-features.ts). Verify the active and reduced-motion paths of drawers, counters, roster or calendar updates, venue labels and one-time synthetic League progress. Keep pricing, status, focus and the booking clock stable during changes.
3. Compare the approved starting main and the candidate in the same production-mode setup. Retain the [mobile thresholds](../../scripts/performance.mjs) of at least 85 performance, LCP below 2,500 ms and CLS below 0.1. Attribute any layout shift and separately verify that motion causes none.

### Evidence for independent review

- Record the revision, route, synthetic scenario, network and CPU settings, viewport and motion preference for each comparison. Reuse the same fixtures for discovery, booking and the owner calendar. Measure before and after request counts, transferred bytes, LCP, CLS and the time at which a real input is accepted. List the first interaction and resulting DOM or server state.
- On a slow connection, hold back the optional effect chunk. Enter a booking value and submit once while that chunk is pending. Verify that the input survives, the server receives one operation and the ticket still reopens. Exercise an outright asset failure separately.
- Change the motion preference while an effect is running. Verify final accessible content and absence of unnecessary motion. Check the hidden tab and off-screen states separately. Test Escape and focus restoration with a save in progress. Record timing samples or a trace as well as stills. Avoid exposing private fixture values in the evidence.
- Use the fictional League policy only. Show one genuine crossing of a tier, then reload, reopen and reverse the qualifying event. No replayed level-up or paid entitlement. Keep customer publication, real delivery, hosted settings and gateway unchanged.

## Scope

- Provide original lightweight effects for futsal; snooker/8-ball; swimming; PS5/gaming PCs; badminton; tennis/table tennis; and the generic indoor-games fallback. Derive the selected effect from the actual sport catalogue. Do not recreate the company logo or use third-party branded assets.
- Place sport effects in the discovery/venue presentation. Keep calendar data, pricing, OTP input, timers and checkout controls stable and immediately usable. Lazy-load optional effects outside the critical interaction path; a failed asset/module retains useful static content.
- Use transform and opacity for short transitions. Operational feedback lasts approximately 150–300ms, with no flashing or persistent distracting loops near data. Pause decorative activity when off-screen or the document is hidden.
- Respect reduced motion on initial render and when the preference changes. The static version conveys the same information. No motion is necessary to understand status, use a control or complete a booking.
- Counters animate only from actual values and settle on the exact accessible total. Announce the final meaningful value, not every animation frame. Unknown/stale/unconfigured states never animate as successful results.
- Drawer and modal transitions preserve native focus containment, Escape, background inertness and logical focus return. They cannot delay the WO05A request recovery interlock or permit duplicate actions.
- League level-up runs once for the actual new earned tier/event; reloading, revisiting and reversals cannot replay a false achievement. Use the accepted tier ledger and never award points in animation code.
- Review raw storage labels in user-facing views: display “Walk-in,” “Phone reservation,” and equivalent readable labels while preserving stable underlying enums. Actual creator names may be shown only through the authorized private profile projection; an unknown creator remains unknown.
- Maintain navy/ivory/gold identity, readable light/dark contrast, large touch targets and truthful saving/update labels. A pulse may show an actual recent server acknowledgement, not a permanent “synced and secure” assertion.

## Acceptance and evidence

Measure representative discovery, booking and owner-calendar routes before and after with identical fixtures, viewport and throttling. Record bundle/request differences, LCP, layout shift and interaction checks. Meet the existing mobile budget; no animation-induced layout shift or deferred booking input. Do not limit performance evidence to the home page.

Browser checks cover all sport mappings, reduced-motion initial/change behavior, unavailable optional assets, hidden/off-screen pause, exact final counters, modal keyboard/focus recovery and one-time/reversed level-up. Exercise 360px, tablet, desktop and 4K layouts; both themes; axe and keyboard. Critical actions remain usable under slow network and CPU throttling.

Capture meaningful still states at 360px/desktop in `ops/evidence/S-06-motion/` (<=2,000,000 bytes). Record short animation observations and measured results in `ops/reports/V2-WO-08C.report.md`; do not claim a still image proves timing or responsiveness. Public image publication follows the current approved evidence policy. Full final-head CI, progress/architecture/trace updates and explicit remaining integration states are required.

## Boundaries

No new pricing, reward rules, fake activity, provider activation or paid assets. Preserve all accepted booking, money, identity and permission behavior. This work completes the motion slice, not the later full hosted acceptance.
