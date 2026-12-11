STATE: PARTIAL

# WO05B configuration checkpoint

PR28 implements the READY configuration scope on `sprint/S-04-configuration`. The current integration checkpoint connects explicit duration/party/add-on intent to guest and owner quotes, holds, replay, tickets, drawer details and duration-preserving moves. Full settings/gallery screens, storage HTTP coverage and final visual evidence remain in progress.

DONE
- Profile, coordinate, deposit-preference, gallery metadata and add-on relations have explicit constraints, grants and RLS; opaque gallery IDs resolve only within the fixed venue-media namespace.
- Configurable unit/hour and player/hour quote helper sums weighted integer rates and rounds once; fixed add-on lines reconcile separately with the service fee.
- New reservation policy columns preserve old rows as unknown; actual saved spans remain authoritative. New inserts snapshot slot/buffer/deposit policy.
- Configuration retains the global exclusive configuration gate before venue/resource gates. No hosted settings or data were changed.

TESTS
- Shared integration run118 at `ff7536c2d40128aaa890d09116ab0bd39a9e2de3`: unit75, lint/typecheck/build, HTTP31 and owner4 passed. PostgreSQL961 passed / 6 failed / 0 skipped; calendar browser failed both layouts on the obsolete missing-add-on assertion. Later ticket/portal/guest/public browser stages were **NOT RUN**. Lighthouse99/99, LCP805.3917/789.88815ms, CLS0; exact Vercel `dpl_GBozaTCuH3WbJKwbZFBejgHTmxYa` READY.
- Current corrections are **NOT RUN at this edit**: non-bypass ownership for configured mutators; explicit owner/staff empty-add-on assertions; correct OTP fixture arguments; known historical owner-party backfill; and original requested minutes for delayed first writes.
- New mobile/desktop tests cover per-player instruction, retired fresh add-on reconciliation, changed slot-policy selection clearing, a lost-before-write request followed by reload/configuration change, and unchanged committed recovery. An unknown request is never reset based on a negative lookup.
- Foundation run116 / [48814327595](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48814327595) at `16d14564f70a66cdf4be63ca2f9dbc6c0b1bb42b`: lint/typecheck, unit75, production build, HTTP30, owner4/calendar2/ticket4/portal1/guest2/public38 and Lighthouse passed. PostgreSQL reported 923 pass / 8 fail / 0 skip; aggregate Bookey CI failed.
- Foundation correction run117 / [48816616309](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48816616309) at `2886bc04b5abd5504b25b6073ccd736c64053cc6`: lint/typecheck/unit/build passed; PostgreSQL955 passed / 4 failed / 0 skipped. The remaining failures were a misplaced DELETE fixture, corrected in this integration. New gallery access, RLS and overnight regressions passed. Vercel `dpl_3eJUoZkfjmwGXvFxJxQ3uC89bX3t` was READY.
- Integration checkpoint checks: **NOT RUN at this edit**. The fixes extend the private-table role matrix, add a narrow portal media lookup wrapper, use empty owned DELETE authorization fixtures while retaining restrictive history/catalog FKs, and preserve previous-day overnight spill during hours edits.
- Lighthouse116: home99/search100, LCP778.8322/776.52095ms, CLS0. Exact-source Vercel `dpl_3M93qJjiKPmr4WZRQwLypWhz8UvZ` was READY; this proves build output, not hosted data-backed behavior.
- Added tests cover exact decimal conversion, the fixed pricing examples, tenant mutation denial, owner-only profile/catalog/deposit/gallery configuration, assigned schedule scope, overnight ranges, registration-document exclusion and saved-policy immutability.
- Existing migration inventory and public-table RLS matrix are extended explicitly. Earlier migration SQL is unchanged.
- Accepted base: PR27 at `dc820cfadeb9dbb3d2dc84fd5b35ded248863eef`, merged as `76d3c8e3d26c36cd31da140ffcc0b8a457a34b79`; run113 `48806494736` and merged-main run114 `48808499620` passed all seven jobs. These results do not validate this new patch.

EVIDENCE
- New screen captures: **NOT RUN**; no screenshot payload is published. Final WO05B uses the approved CI capture plus metadata-only repository index contract.
- Existing reports, images and the WO05A metadata-only index remain intact.

RISKS / REMAINING
- This is an intermediate backend checkpoint; new configured booking/guest/owner paths, duration-preserving moves, settings UI and gallery serving must be completed and tested before review.
- Migration022 connects legacy unit adapters and explicit configured requests. Replay precedes current configuration, full-span availability includes buffer conflicts, and moves use the actual saved span. Legacy unknown slot size stays null. A reviewed move quote detects configuration changes; historical compatibility signatures remain available.
- Existing paid-move regression now obtains the same refund obligation from a lower destination rate while asserting unchanged duration; it no longer relies on shortening a two-slot booking.
- Local dependency/browser execution is unavailable; GitHub CI is the authoritative execution environment. No unexecuted check is counted as passing.
- Real delivery configuration, hosted migrations, actual credentials, gateway collection and customer release remain separate gates.

OWNER ACTIONS
None for continued implementation. No hosted activation or screenshot publication is requested by this checkpoint.
