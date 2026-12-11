STATE: PARTIAL

# WO05B configuration checkpoint

PR28 implements the READY configuration scope on `sprint/S-04-configuration`. The current integration checkpoint connects explicit duration/party/add-on intent to guest and owner quotes, holds, replay, tickets, drawer details and duration-preserving moves. Owner settings, public venue information and private/public gallery routes are now connected. Their HTTP/browser validation, final visual evidence and documentation closeout remain in progress.

DONE
- Profile, coordinate, deposit-preference, gallery metadata and add-on relations have explicit constraints, grants and RLS; opaque gallery IDs resolve only within the fixed venue-media namespace.
- Configurable unit/hour and player/hour quote helper sums weighted integer rates and rounds once; fixed add-on lines reconcile separately with the service fee.
- New reservation policy columns preserve old rows as unknown; actual saved spans remain authoritative. New inserts snapshot slot/buffer/deposit policy.
- Configuration retains the global exclusive configuration gate before venue/resource gates. No hosted settings or data were changed.

TESTS
- Latest executed combined checkpoint `20a5aadb71da9723297ee34d495c41bb0c0e0b21`: [run121 / 48825006686](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48825006686) was RED. PostgreSQL972 passed / 0 failed / 0 skipped, including repeated same-window corrections, held snapshot continuity, exact mutator ownership and committed legacy recovery versus missing-duration rejection. Unit75, production build and Lighthouse passed. Exact-source Vercel READY was independently inspected by the Tech Lead.
- Lint failed on three unescaped JSX apostrophes; the standalone typecheck was NOT RUN downstream. The build's TypeScript check passed. HTTP39 contained35 passes/4 failures (including parent): the synthetic Storage mock did not implement the installed client's plain object GET, so valid upload read-back returned503. All browser journeys were NOT RUN downstream.
- This corrective browser checkpoint escapes the JSX text, supports the exact authenticated Storage object GET with preserved byte/hash assertions, updates existing portal labels, keeps gallery cover inputs synchronized, and adds four width/theme journeys. Its execution is **NOT RUN at this edit**.
- Prior run119 at `aad4717`: DB969 pass, quality/unit/build and HTTP31 pass; owner4/calendar2/ticket4/portal1 and two configured guest cases passed; two older guest cases failed an ambiguous selector and public tests were NOT RUN. That selector was corrected in the settings checkpoint. Earlier run116/117/118 red results remain part of the PR history; none were accepted as complete.
- Actual hosted Storage, mail delivery, migrations and user flows remain **NOT RUN**. CI uses loopback Auth/Storage and generated pixels only.

EVIDENCE
- New screen captures: **NOT RUN**; no screenshot payload is published. Final WO05B uses the approved CI capture plus metadata-only repository index contract.
- Existing reports, images and the WO05A metadata-only index remain intact.

RISKS / REMAINING
- This is an intermediate configuration/UI checkpoint. The corrected Storage HTTP tests and full configuration browser evidence must pass before review. Existing and new booking regression suites remain required.
- Migration022 connects legacy unit adapters and explicit configured requests. Replay precedes current configuration, full-span availability includes buffer conflicts, and moves use the actual saved span. Legacy unknown slot size stays null. A reviewed move quote detects configuration changes; historical compatibility signatures remain available only to trusted internal callers, not the public gateway.
- Existing paid-move regression now obtains the same refund obligation from a lower destination rate while asserting unchanged duration; it no longer relies on shortening a two-slot booking.
- Gallery indexes follow actual venue filters/order; representative fixture checks are added. No measured speedup is claimed.
- Local dependency/browser execution is unavailable; GitHub CI is the authoritative execution environment. No unexecuted check is counted as passing.
- Real delivery configuration, hosted migrations, actual credentials, gateway collection and customer release remain separate gates.

OWNER ACTIONS
None for continued implementation. No hosted activation or screenshot publication is requested by this checkpoint.

Same-window price publication updates the scoped rule deterministically; ambiguous equal-priority windows are rejected with a usable Rate to edit form. The real DB correction/held-continuity regression passed in run121; new visible-form and cover-switch assertions await this checkpoint.
