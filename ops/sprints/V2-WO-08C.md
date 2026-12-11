# WO-08C · Measured sport motion and interface polish

**DRAFT.** Dispatch after WO-08B acceptance and healthy main. Branch `sprint/S-06-motion`. [Parent scope](V2-WO-08.md) · [Owner directive §5.9, 6.8, 7](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Add the requested sport identity and calm feedback while preserving clear booking decisions, fast input and the original Bookey brand. Reuse `src/hooks/use-bookey-motion.ts`, `src/components/motion-features.ts`, existing press feedback, tokens and the installed Motion library. A new animation or 3D dependency needs a measured purpose; decorative complexity is not a requirement.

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
