STATE: PARTIAL

# WO05A · Owner bookings and Closed Today

[PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26), `sprint/S-04-owner-operations`. This is the initial backend checkpoint, submitted for concurrent Tech Lead inspection while user-facing integration continues. WO04 was accepted as d460e1cb643ffe2d79140cf3d16a226223cf5549 and its main run48773269003 passed all seven jobs.

## DONE

- Added forward migration020 for private supplied booking details, closure groups/events and operation-response recovery.
- Added owner quote/options/create and closure preview/close/reopen RPCs, with existing exclusion/payment/completion contracts retained.
- Added a shared authoritative closure predicate to booking writers and public/private projections, plus canonical configuration/venue/resource/row gates.
- Added focused real-DB tests for supplied/unverified details, tenant scope, stale previews, invalidated holds, preserved paid bookings, targeted reopen, future resources and controlled lock races.

## TESTS

At e30114b2d8a3f51f82c79858fc0774d4a76a73a5, [run48777979043](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48777979043) passed lint/typecheck, Vitest, build and Lighthouse. PostgreSQL reported 873 PASS / 4 FAIL out of 877 tests; the new owner/closure groups passed, but existing non-demo mode tests exposed a P1 provenance regression. Ticket HTTP also failed (unexpected 201 instead of 422), preventing browser execution.

The correction restores the latest007 inventory/manual definitions plus the intended locks; all18 replaced functions were audited against their latest predecessor through019. Existing mode tests are unchanged and dedicated unpriced-block/inactive-replay checks are added. Corrected-head results are **NOT RUN at this edit**; the P1 is unresolved until verified by CI. Local Windows execution remains NOT RUN because the managed sandbox fails before launch.

## EVIDENCE

New UI, HTTP/browser journeys and screenshots are pending. Final evidence belongs in `ops/evidence/S-04-owner-operations/`; prior accepted evidence remains unchanged.

## RISKS

The new lock order and closure integration require actual PostgreSQL/race execution. Configuration's exclusive gate serializes configuration writes across venues; ordinary booking writers share that global gate. Supplied contacts are private and unverified. Add-on/per-player configuration remains slice B, not a completed A feature. Hosted delivery/activation and customer launch are outside this checkpoint.

## OWNER ACTIONS

None. Developer continues through actual CI failures and UI/HTTP/browser completion. Tech Lead reviews the backend checkpoint without treating the whole slice or WO05 as accepted.
