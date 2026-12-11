STATE: READY_FOR_REVIEW

# WO05A · Owner operations and delivery-boundary closeout

This is [PR27](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/27), the selective [WO05A closeout](../sprints/V2-WO-05A-CLOSEOUT.md) on `sprint/S-04-owner-review`, based on accepted PR25 main `64ad53dfe78b3c9ad6786bf0a1c158d200e2bfae` and Tech Lead ops parent `e0db61396e03cb80483e0292de292b12a083683a`. It preserves the accepted application's source and guest-flow tests. Only three new delivery-boundary test files, their package command, reconciled documentation and text-only evidence metadata are added.

The previous owner application was externally merged through [PR26](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/26). Its final tested source was `d2867ad71225e9a2b8f03a0b6ff5afa16f0d21df`. The separate `ff3f40c46d8c53ea4e5591fbc139e1161c346d10` integration was preserved after that PR closed; its added boundary suites were **NOT RUN** there. This closeout selects those tests rather than copying its stale application/ops files.

**The new combined-source CI is pending at this edit.** READY_FOR_REVIEW submits the concrete package under the recorded evidence-storage exception; it does not claim that new tests passed. Acceptance requires all seven checks on the resulting frozen head.

## DONE

- Calendar-first creation uses engine-generated starts, server quote revisions, bounded players, private supplied customer details and actual creator. Supplied contact remains unverified.
- Private RLS closure groups preserve confirmed/manual bookings and recorded money, permanently invalidate overlapping holds, cover future resources and support exact-group reopen without weakening inventory exclusion.
- Ordered configuration/venue/resource/row locks, current authorization after waiting and stale-preview checks cover claim/closure/configuration races. Immutable operation fences and guarded browser finalizers prevent duplicate delayed writes or damage to newer requests.
- Four dark/light 360px/1440px owner journeys exercise accessible forms, focus restoration, public/held refresh, private details, offline records and recovery. The capture index records the 32 actual inspected images without publishing their payloads.
- New actual issue/route and real-PostgreSQL HTTP tests cover delivery allowlisting, disabled modes, cookie/proof boundaries and failed-delivery cooldown. The random UUID/OTP substring comparison was removed; exact response shape and hashed code identity remain asserted.

## TESTS

| Source and run | Executed results |
| --- | --- |
| Owner application `d2867ad`, [run104 / 48788724817](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817) | All seven jobs PASS. Unit47; PostgreSQL894; HTTP18; owner4/calendar2/ticket3/portal1/guest2/public38. No failures/skips. Lighthouse99/100, LCP780.5589/784.99075ms, CLS0/0. |
| Accepted repair `1233bedd`, [run110 / 48801005914](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48801005914) | All seven jobs PASS. Lint/strict TypeScript/build; unit48; PostgreSQL894; HTTP18; owner4/calendar2/ticket4/portal1/guest2/public38. No failures/skips. Lighthouse100/100, LCP775.48555/779.66005ms, CLS0/0. |
| Accepted main `64ad53d`, [run111 / 48804321251](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48804321251) | All seven jobs PASS, independently verified by Tech Lead. Its tree exactly matches reviewed PR25 tree4601b3b. |
| Preserved `ff3f40c` boundary additions | NOT RUN; no workflow ran for that closed-PR branch update. |
| This selective closeout | NOT RUN at publication; exact-head CI is required. |
| Local, real mail and hosted functional acceptance | NOT RUN. CI is authoritative; the local checkout was stale and a fresh clone could not resolve GitHub. No live provider or hosted data is used. |

The new unit suite calls the actual guest-code route and provider boundary. It proves denied recipients create no challenge or send; Production/local/mixed/incomplete settings fail closed; one normalized allowed recipient receives only proof plus an HttpOnly SameSite Secure cookie; no OTP/provider receipt escapes; uncertain delivery returns 503 and retry remains cooldown-blocked.

The new production-HTTP suite uses real disposable PostgreSQL and a child-process fetch preloader. It intercepts only the provider's fixed endpoint, validates the synthetic outbound contract, blocks every other external HTTP request and records only attempt counts plus a boolean. It verifies no challenge/send for denied recipients or disabled settings; allowed success; and network, HTTP and malformed-receipt failure followed by real 60-second cooldown and later recovery. This test mechanism does not add a production endpoint override or send email.

Existing full database, HTTP, browser, accessibility and performance checks remain required. No workflow/check configuration or earlier evidence validation is weakened. The inherited migration020 provenance/manual regression is resolved in executed backend/application runs; its latest007 provenance, active-business replay and unpriced-block safeguards remain covered. PR25's blank/non-first/stale choice, known rejection and unknown-write recovery, and both-width same-booking QR check-in remain unchanged.

## EVIDENCE

[Text-only capture index](../evidence/S-04-owner-operations/README.md) and its [machine-readable metadata](../evidence/S-04-owner-operations/capture-index.json) identify all 32 captures from d286, [browser job149996096084](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48788724817/job/149996096084). Tech Lead independently inspected every actual image and verified source, dimensions and SHA256. No material visual finding remained. Supplied fields/creator identifiers were masked; fixtures used DEMO courts and fabricated 2030 bookings.

The image bytes total948,279 and remain **unpublished in the repository**. This directory contains25,389 bytes of metadata/text only, below the2,000,000-byte per-sprint budget. The earlier evidence totals3,084,907 bytes; adding this text index produces3,110,296 aggregate bytes, reported informationally. The final checker still validates every earlier required image and the per-sprint size cap; it does not claim WO05A image-byte validation from absent repository files.

Automatic approval review rejected the regular public image blob upload and a permitted same-action retry. Publication stopped. The Tech Lead approved a narrow metadata-only storage exception in [decisions](../DECISIONS.md); it omits the blocked payload rather than using another route. There are no embedded images, base64 payloads or links to nonexistent screenshot files. The separate screenshot-specific Owner question remains pending. Any later UI change needs its own actual review; these captures retain their original d286 provenance.

## RISKS

Configuration changes serialize under an exclusive transaction gate; ordinary writers share it and serialize briefly per venue. Supplied contact is unverified. Full profile/gallery, ten-sport configuration, player pricing and add-ons remain WO05B. Calendar four-second and public/held eight-second refresh are polling; Realtime/reconnect remains WO10-C.

The optional single-recipient Preview email adapter is unchanged and disabled/unconfigured. Intercepted fixtures do not prove received-inbox delivery, trusted ingress, hosted Auth/Storage/channel isolation, provider revocation or customer release. Closing records no notification or money movement. No online payment or League credit is claimed.

PR25's documented unknown guest-request limitation remains: a negative lookup alone cannot authorize abandoning an earlier unknown write. The owner operation fence does not imply a guest abandonment fence.

## OWNER ACTIONS

None for code closeout under the Tech Lead's metadata-only exception. Screenshot payload publication remains deferred pending its separate explicit approval; no retry or alternate upload is authorized here. After exact-head green CI and Tech Lead acceptance, proceed to WO05B on its dispatched branch. Developer does not merge.
