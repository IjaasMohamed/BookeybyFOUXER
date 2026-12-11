STATE: PARTIAL

# WO05B configuration checkpoint

PR28 implements the READY configuration scope on `sprint/S-04-configuration`. The current integration checkpoint connects explicit duration/party/add-on intent to guest and owner quotes, holds, replay, tickets, drawer details and duration-preserving moves. Owner settings, public venue information and private/public gallery routes are now connected. Their HTTP/browser validation, final visual evidence and documentation closeout remain in progress.

DONE
- Profile, coordinate, deposit-preference, gallery metadata and add-on relations have explicit constraints, grants and RLS; opaque gallery IDs resolve only within the fixed venue-media namespace.
- Configurable unit/hour and player/hour quote helper sums weighted integer rates and rounds once; fixed add-on lines reconcile separately with the service fee.
- New reservation policy columns preserve old rows as unknown; actual saved spans remain authoritative. New inserts snapshot slot/buffer/deposit policy.
- Configuration retains the global exclusive configuration gate before venue/resource gates. No hosted settings or data were changed.

TESTS
- Run123 at `531f9509760dd553e869e963375b230a11925a4b` passed PostgreSQL977/977, unit75, lint/typecheck, build, HTTP39 and Lighthouse. The database log confirms both catalog/claim commit orders, stale move quote rollback and mixed unit/player rounding. Vercel deployment `dpl_3MMQQfiM1veVJDAZ4iU2t7Fuonbv` was READY with compilation and TypeScript verified. [Run123](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48828157527)
- GitHub showed the configuration-browser step in progress from 16:44:49Z through 18:56Z on 11 December. The completed-job log was unavailable. This corrective commit supersedes that stalled execution. Its four journeys, later browser suites and visual evidence cannot be counted as passing.
- Run123's configuration step was cancelled at 19:00:15 UTC after more than two hours without a completed case.
- Run124 at `6dab5faef627c82feff71140923d4bdc24f5d1f6` passed lint, standalone typecheck, build, unit75/75, PostgreSQL977/977 and HTTP39/39 including unchanged prices after the old missing-basis form. Lighthouse scored home99/search100, LCP786.52/785.48 ms, CLS0/0. Vercel deployment `dpl_EpPaUAcK19gZHz7bnqZLR14mnXUM` was READY. Each configuration browser worker failed on the response-body read after its first photo upload returned201. Later browser suites were NOT RUN. [Run124](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48853413167)
- Run125 at `9de5ab3f3297822cdc823da5bbcd5eab27d723ee` passed lint, standalone typecheck, build, unit75, PostgreSQL977, HTTP39 and Lighthouse. Exact-source Vercel deployment `dpl_J6hWTKuBq5LxhMcuAr39avYEwJDX` was READY. All four configuration cases verified all ten sports, photo decoding, public gallery, owner quote/collection and guest hold. They failed after the successful add-on rename because the test expected its original summary to remain. Later browser suites were NOT RUN. [Run125](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48857262480)
- Run126 at `a17b8e1d7db4ffb4503f95b691901e20388e568c` passed quality, build, unit75, PostgreSQL977, HTTP39 and Lighthouse. Its Vercel preview `dpl_CAPmyKKxeSPMZLkCskWAGHmjsQ9v` was READY. Each browser case verified the renamed and retired item, fixed party guidance, semantic Total emphasis, computed theme, the original confirmed ticket and post-move ledger. The final screenshot locator incorrectly searched for a second dialog inside the payment section. Restricted staff and downstream browser suites were NOT RUN. [Run126](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48858866216)
- Run127 at `f515bf3ebd2ea647769121ff4b392286a46e7d77` passed lint, standalone typecheck, build, unit75/75, PostgreSQL977/977, HTTP39/39, configuration4, owner4, calendar2, ticket4, portal1 and two configured guest cases. The two original guest cases timed out waiting for the pending page's public availability poll. Public E2E was NOT RUN and the aggregate failed. Lighthouse home/search 100/100, LCP786.10/778.99 ms, CLS0/0. Matching Vercel deployment `dpl_ERF9EyFe4f4SLTAJSqBxYMbDraNx` was READY. [Run127](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48860277345)
- The page again polls during pending recovery using its saved selection. It accepts current closure notices and protects the pending identity and outcome message from fresh or failed poll responses. The original occupied-slot request and same-booking replay checks remain. An additional browser assertion checks a newly published closure and saved duration, party and add-on query parameters. Corrective execution pending.
- The Tech Lead separately rehearsed verified migrations and seed on a loopback PostgreSQL18.6 fixture. Dump/restore at the 12-version prefix matched 19 table digests and 67 fixture rows. Nine forward versions applied, all 30 application tables had RLS and six pre-existing projections were preserved. Three local preview-mail adapter tests passed without network access.
- Run122 passed database972, unit75, quality, build, HTTP39 and Lighthouse. Its four configuration cases stopped at the Sport label. Eight partial captures were emitted. Run121's earlier JSX and synthetic Storage failures were corrected and their checks passed in run122.
- Actual hosted Storage, real mail, hosted migrations and customer flows remain **NOT RUN**. Tests use disposable PostgreSQL, loopback providers, synthetic identities and generated image bytes.

EVIDENCE
- All 60 original configuration captures at 360 × 800 and 1440 × 1000 in both themes were independently inspected. SHA-256, JPEG dimensions, source, viewport and theme matched the CI bytes. The images total 1,880,225 bytes, the text index totals 24,065 bytes, and the combined 1,904,290 bytes fit the sprint budget. [Index](../evidence/S-04-configuration/README.md) · [Independent review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28#issuecomment-7632694283)
- Existing reports, images and the WO05A metadata-only index remain intact.

RISKS / REMAINING
- This is an intermediate configuration/UI checkpoint. Storage HTTP39 passed in run122; the full configuration and preserved downstream browser suites must still pass before review. Existing and new booking regression suites remain required.
- Migration022 connects legacy unit adapters and explicit configured requests. Replay precedes current configuration, full-span availability includes buffer conflicts, and moves use the actual saved span. Legacy unknown slot size stays null. A reviewed move quote detects configuration changes; historical compatibility signatures remain available only to trusted internal callers, not the public gateway.
- Existing paid-move regression now obtains the same refund obligation from a lower destination rate while asserting unchanged duration; it no longer relies on shortening a two-slot booking.
- Gallery indexes follow actual venue filters/order; representative fixture checks are added. No measured speedup is claimed.
- Local dependency/browser execution is unavailable; GitHub CI is the authoritative execution environment. No unexecuted check is counted as passing.
- Real delivery configuration, hosted migrations, actual credentials, gateway collection and customer release remain separate gates.

OWNER ACTIONS
None for continued implementation. No hosted activation or screenshot publication is requested by this checkpoint.

Same-window price publication updates the scoped rule deterministically; ambiguous equal-priority windows are rejected with a usable Rate to edit form. The real DB correction/held-continuity regression passed in run121; new visible-form and cover-switch assertions await this checkpoint.
