STATE: PARTIAL

# WO05B configuration checkpoint

PR28 implements the READY configuration scope on `sprint/S-04-configuration`. The current integration checkpoint connects explicit duration/party/add-on intent to guest and owner quotes, holds, replay, tickets, drawer details and duration-preserving moves. Owner settings, public venue information and private/public gallery routes are now connected. Their HTTP/browser validation, final visual evidence and documentation closeout remain in progress.

DONE
- Profile, coordinate, deposit-preference, gallery metadata and add-on relations have explicit constraints, grants and RLS; opaque gallery IDs resolve only within the fixed venue-media namespace.
- Configurable unit/hour and player/hour quote helper sums weighted integer rates and rounds once; fixed add-on lines reconcile separately with the service fee.
- New reservation policy columns preserve old rows as unknown; actual saved spans remain authoritative. New inserts snapshot slot/buffer/deposit policy.
- Configuration retains the global exclusive configuration gate before venue/resource gates. No hosted settings or data were changed.

TESTS
- Run119 / [48820474351](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48820474351) at `aad4717c4a4da75df7a5796daaad0190674777fe`: PostgreSQL969 passed / 0 failed / 0 skipped; lint/typecheck/unit75/build passed. HTTP31, owner4/calendar2/ticket4/portal1 passed. Both new configured guest scenarios passed; both older guest cases failed at an ambiguous combobox selector. Public38 was **NOT RUN** downstream. That locator is corrected to the labelled start-time field.
- Current configuration/gallery checkpoint checks: **NOT RUN at this edit**. It additionally requires explicit requested duration for an uncommitted public claim, while recovering a committed legacy key before current configuration. Internal legacy signatures are unavailable to the gateway. Tests cover legacy-session HTTP recovery and missing-duration rejection.
- New owner settings/profile/gallery routes and intercepted Storage tests are included. Actual hosted Storage, mail delivery, migrations and user flows are **NOT RUN**.
- Run119 Lighthouse99/99, LCP800.73605/790.48865ms, CLS0; exact Vercel `dpl_AWtvCtJnt3U6xvFgFjB2wx3J7Pm6` READY. This is build verification, not hosted functional acceptance.
- Prior checkpoints: run116 `16d1456` DB923/931; run117 `2886bc0` DB955/959; run118 `ff7536c` DB961/967 and obsolete calendar empty-state assertions. All were red and were never accepted as complete.
- Fixed quote, policy snapshot, known historical-party, actual-duration move and offline cash assertions remain in the real PostgreSQL suite. Role matrices retain all prior tests and enumerate configured mutator signatures explicitly.

EVIDENCE
- New screen captures: **NOT RUN**; no screenshot payload is published. Final WO05B uses the approved CI capture plus metadata-only repository index contract.
- Existing reports, images and the WO05A metadata-only index remain intact.

RISKS / REMAINING
- This is an intermediate configuration/UI checkpoint. New settings/gallery HTTP tests and full browser evidence must execute before review. Existing and new booking regression suites remain required.
- Migration022 connects legacy unit adapters and explicit configured requests. Replay precedes current configuration, full-span availability includes buffer conflicts, and moves use the actual saved span. Legacy unknown slot size stays null. A reviewed move quote detects configuration changes; historical compatibility signatures remain available.
- Existing paid-move regression now obtains the same refund obligation from a lower destination rate while asserting unchanged duration; it no longer relies on shortening a two-slot booking.
- Gallery indexes follow actual venue filters/order; representative fixture checks are added. No measured speedup is claimed.
- Local dependency/browser execution is unavailable; GitHub CI is the authoritative execution environment. No unexecuted check is counted as passing.
- Real delivery configuration, hosted migrations, actual credentials, gateway collection and customer release remain separate gates.

OWNER ACTIONS
None for continued implementation. No hosted activation or screenshot publication is requested by this checkpoint.

Same-window price publication now updates the scoped rule deterministically; ambiguous equal-priority windows are rejected. New DB/HTTP regressions check repeated corrections and held-value continuity. Execution for this checkpoint remains NOT RUN.
