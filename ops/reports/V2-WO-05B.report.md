STATE: READY_FOR_REVIEW

# WO05B venue configuration and configured bookings

## DONE

- Owners can manage the venue profile, gallery, facilities, cancellation information, ten sports and their units, capacity, duration bounds, buffers, multi-interval opening hours, maintenance and deposit preferences. The public profile displays the supplied settings and currently eligible photos.
- The pricing form accepts ordinary LKR and requires a per-unit or per-player hourly basis. The server rounds once across rate boundaries. It prices add-ons by booking or player. Correcting an existing rate protects held quotes, and reusing a cached minor-unit form cannot change a published price.
- Guests deliberately choose an available start for the complete requested duration and party. Pending requests preserve their original inputs and remain recoverable while the page refreshes venue closure notices. An old uncommitted request with an unknown original duration receives an explicit rejection.
- Owner and guest bookings retain their actual duration, party and itemized add-ons. Moving a paid booking requotes the destination base, keeps its cash history and exposes any resulting offline refund obligation. Fixed synthetic journeys assert the LKR 2,854 collection, 90-minute duration and LKR 900 refund obligation.
- Authorized owners can upload photos, edit alternative text and ordering, select a cover and enable public display. Uploads are read back and verified, and private registration documents have a separate storage and access path. Restricted staff and unrelated tenants remain scoped.

## TESTS

The complete application revision `56ca192673a5ac0a9de1c92bf9eaa256a6f7edd8` passed all seven required Bookey CI jobs. The evidence validator also confirmed the 60-entry metadata index and combined byte limit. [Run128](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48863894365) · [Browser job](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48863894365/job/150262269811)

Lint, standalone typecheck and production build passed. Vitest passed 75/75 across 15 files. PostgreSQL passed 977/977 with no skips. Real HTTP tests passed 39/39 against isolated PostgreSQL and loopback Auth/Storage. Chromium passed configuration4, owner4, calendar2, ticket/QR4, portal1, guest4 and public38. The guest checks observed the page’s own poll for its occupied slot, kept the saved resource/date/duration/party/add-ons across a configuration edit, showed a newly scheduled closure without overwriting recovery guidance, and recovered the same booking.

Mobile Lighthouse medians were 99/99 for home and search, with LCP 801.53/790.27 ms and CLS 0/0. Vercel deployment `dpl_7ABmrkrAXFfz5MBJUmHezZXJ12i1` built the matching source and reached READY. The Tech Lead verified HTTP 200 for the customer, business and admin page shells. Hosted data-backed booking and genuine provider delivery remain unverified.

This review submission changes the report and progress record. Its own CI and Vercel results are pending at commit time. The Tech Lead will verify the frozen submission head before acceptance.

## EVIDENCE

The Tech Lead inspected all 60 originals from run127 at `f515bf3ebd2ea647769121ff4b392286a46e7d77`. Those four configuration cases passed on both viewports and themes. The two original guest recovery cases failed later in that run. Their application correction and executed result are recorded above. Both reviewers verified the original JPEG hashes and dimensions. The index totals 24,065 text bytes and identifies 1,880,225 image bytes, for a combined 1,904,290 bytes against the 2,000,000-byte limit. [Capture index](../evidence/S-04-configuration/README.md) · [Independent visual review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/28#issuecomment-7632694283)

The Tech Lead separately ran a PostgreSQL 18.6 loopback upgrade rehearsal. A dump and restore at the twelve-version prefix matched 19 table digests and 67 fixture rows. Nine forward versions applied, all 30 application tables had RLS, and six original projections survived. Three local preview-mail adapter tests also passed. [Hosted execution record](../owner/V2_HOSTED_EXECUTION_PLAN.md)

A second PostgreSQL 18.6 rehearsal created a confirmed 90-minute ticket and recorded LKR 100 before the configuration upgrade. The 281,460-byte dump restored in 834 ms. All 29 relation digests and 84 rows matched. After three forward migrations, moving the booking retained its QR identity, 90-minute duration and LKR 50 fee. Replaying its receipt still produced one LKR 100 payment entry. These were local synthetic rehearsals.

## CHECKPOINT HISTORY

- Runs 116–119 exposed gallery role access, fixture construction, non-bypass function ownership, legacy party and duration behavior, and obsolete calendar/start-control assertions. The database suite now covers directory permissions, writes/replays across configuration changes, grant boundaries and the legacy upgrade path.
- Runs 121–122 exposed JSX lint errors, an incorrect intercepted Storage download route, and a select without an unambiguous accessible name. The HTTP suite now checks the installed Storage SDK against generated photo/PDF fixtures and denies cross-scope access.
- Run123 passed database977, unit75 and HTTP39. Its browser step was cancelled after more than two hours without a completed case. Run124's bounded workers isolated an upload response-body wait after HTTP201. The browser now matches each rendered image to its stored opaque ID and decoded width.
- Run125 reached all four configured guest holds, then searched for an add-on under its old name after a successful rename. Visual review caught the stale player prompt, the wrong total emphasis and a light profile captured in dark mode. Run126 passed the original ticket, move and ledger assertions before its final payment-section screenshot locator failed. Run127 produced the complete reviewed capture set and exposed the pending-poll regression.

## RISKS AND OWNER ACTIONS

Actual hosted Storage, genuine email delivery, hosted migration application and a data-backed customer release were NOT RUN in these fixtures. The pay-at-venue enablement remains trusted and default-off for non-demo businesses. A deposit preference records requested terms. The remaining platform subscription invoice flow and administrative service-fee setup belong to WO06A.

The Tech Lead owns acceptance after reviewing the frozen head. No Owner action is required for this configuration milestone.
