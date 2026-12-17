# WO-08C · Sport identity and feedback

[Assignment](../ops/sprints/V2-WO-08C.md) · [Measurements and limits](../ops/reports/V2-WO-08C.report.md) · [Evidence](../ops/evidence/S-06-motion/README.md)

| Interaction | Source of truth | Presentation and check |
| --- | --- | --- |
| Find a sport, follow the venue link or open it directly | [Catalogue](../src/data/sports.json), search row and [039](../supabase/migrations/20261217003900_resource_sport.sql) | [Original inline art](../src/components/sport-scene.tsx) has reserved dimensions and is hidden from assistive technology. The adjacent real label and booking link work before effects load. A new ID gets dice with its supplied label. A missing label stays unspecified. |
| Find times and claim | [Guest form](../src/app/reserve/guest-hold.tsx) | The existing recovery gate owns input readiness. Press feedback only observes the button. The submit handler, quote, expiry, verification, confirmation and private ticket have no dependency on the effect import. |
| Open or save at the desk | [Calendar](../src/components/portal/calendar.tsx), native dialogs and [request interlock](../src/components/portal/owner-requests.ts) | Open immediately, keep focus inside while the save disables controls, close only after a permitted action. Escape returns to the opener or recorded reservation. Display Walk-in and Phone reservation without changing the stored enums. No creator name is inferred from a UUID. |
| New arrival | Calendar cursor and day or month totals | Animate a changed server count and a positive arrival notice. One polite final count, no interpolated numbers. Empty, failed and initial reads do not celebrate. |
| Fictional League | [035](../supabase/migrations/20261216003500_reviews_league.sql) and [League panel](../src/components/community/panel.tsx) | The enabled programme and server notice together trigger the tier heading. The existing event ledger consumes the notice. No UI points writes, benefit activation or replay on reopening or correction. |

## Motion and timing

The [shared hook](../src/hooks/use-bookey-motion.ts) checks the media query before import and before play. A preference change cancels the current effect. Visibility and intersection independently pause it. Without an observer or when the import fails, the static content remains in place. One-shot [Motion mini](../src/components/motion-features.ts) effects change only transform or opacity. Operational durations are 160 ms for press, 180 for count, 200 for drawers, 220 for arrival and 280 for tier. Sport cues last 900 ms once in view.

| Sport | Cue |
| --- | --- |
| Futsal | Panelled ball follows a short arc toward the goal. |
| Snooker, 8-Ball | A polished ball or a marked eight rolls to rest. |
| Swimming Pool | Concentric ellipses expand and settle. |
| PS5 gaming, Gaming PCs | Gold pixels rise with a soft glow. |
| Indoor badminton | A shuttle follows an angled arc. |
| Indoor tennis, Indoor table tennis | A seamed ball or a smaller table ball bounces once. |
| Indoor games and fallback | A die tips and settles. |

## Replay

With local dependencies and no hosted bindings, run `pnpm build` then `node --test tests/integration/motion-browser.test.mjs`. For a short focus check use `node --test --test-name-pattern=Exact tests/integration/motion-browser.test.mjs`. The [browser probe](../tests/integration/motion-browser.test.mjs) observes native Web Animations start, duration and finish in page milliseconds. An interrupted effect can end in cancellation. It samples layout shifts separately, including entries near input. Escape is tested with the save request held, again after the server responds and on the reduced path with no pending work.

For the [Windows path correction](../ops/evidence/S-06-motion/README.md#portable-score-replay) use the probe from `2a9208a` or later. Native Windows replay remains independent. To reproduce performance use the [profile script](../scripts/profile-motion.mjs) from the repository root, after a production build. Copy the script outside the tree before comparing an earlier checkout. Run `node /tmp/profile-motion.mjs`, `node /tmp/profile-motion.mjs --lead`, `node /tmp/profile-motion.mjs --scores` and `pnpm perf` separately. Never retain a raw Lighthouse report from a signed-in session.
