STATE: PARTIAL

# WO05A · Owner bookings and Closed Today

[PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26), `sprint/S-04-owner-operations`. This checkpoint adds the calendar entry points and HTTP integration. It is not the final review submission. WO04 is accepted at d460e1cb643ffe2d79140cf3d16a226223cf5549.

## DONE

- Forward migration020 stores private supplied booking details, actual creator, closure groups/events and retry responses.
- Primary Add booking / Closed Today actions and available-interval selection use the server slot engine, quote, capacity and permission checks. Contact remains supplied and unverified.
- Closure preview keeps confirmed/manual bookings and recorded money, cancels overlapping unconfirmed holds with history, and reopens only the chosen group.
- Public availability/discovery receives sanitized owner closure intervals with eight-second refresh. Calendar remains four-second polling.
- Added quote fingerprints, post-gate business authorization, bounded suspension races, operation recovery and deterministic modal focus restoration.

## TESTS

At b9ce19a075e1bc57d40ee0e251a2011b604074e6, Bookey run96 passed all seven jobs. Tech Lead independently verified PostgreSQL **880/880**, existing HTTP13, calendar2, ticket/QR3, portal1, guest2 and public38. This resolves the earlier P1 provenance/manual regression; latest007 semantics and existing payment-mode tests are retained.

Run97 at bd38cec8 passed the production build but failed migration parsing (a duplicated function tail), one hook lint check and one unit expected response shape. HTTP stopped at migration setup. These concrete issues are corrected in this checkpoint; its results remain **NOT RUN at this edit**. Run98 at eeaa03df passed lint/typecheck, unit, database and build. Owner HTTP passed permissions/details/quote recovery but its public closure step failed503 because that new fixture omitted gateway role membership; the fixture is corrected here. Both-theme browser journeys, delayed-write recovery, held status refresh, slot-origin/buffer and configuration-first races are now wired into CI; their new results and screenshots remain pending. Local execution remains **NOT RUN** because managed sandbox preparation fails before process launch. No hosted functional acceptance is claimed.

## EVIDENCE

New evidence will be committed under `ops/evidence/S-04-owner-operations/` after actual browser execution; all prior accepted evidence remains intact.

## RISKS

Configuration takes an exclusive transaction gate before rows; booking writers share that gate, then take venue, sorted resource and reservation locks. This serializes configuration across venues. Supplied customer requests remain only in private booking details, not the shared staff note. Add-on/per-player configuration stays slice B. Real notification delivery, hosted server bindings and customer launch are not established by synthetic CI or an automatic preview.

## OWNER ACTIONS

None. Developer continues through observed CI failures, new browser coverage, evidence and final review submission. Only slice A is in scope; whole WO05 remains incomplete until B is accepted.

### Run100 integration checkpoint

At e9989404bc6de40a102e75a89645644d41c451e4, [run48784365320](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48784365320) passed PostgreSQL889/889 (zero skips), HTTP17/17, lint/typecheck, unit, build and Lighthouse. New browsers failed from the fixture mailbox prefix and a calendar readiness assertion; no complete browser acceptance is claimed. Partial images exposed premature quote capture before the asynchronous quote rendered. This checkpoint fixes the fixture/readiness and asserts that total/Create are fully within the viewport before capture, plus initial-preview recovery and editable debounce. Final browser results remain pending.
