# Private Broadcast revocation

[Correction `d8848d646299b06ebb432655dce4438a1aea0f12`](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/d8848d646299b06ebb432655dce4438a1aea0f12) · [Review request](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/35#issuecomment-7654592331) · [Service pins](../../owner/V2_HOSTED_EXECUTION_PLAN.md#disposable-restore-service-versions)

**PASS on a disposable internal Docker network.** The PostgreSQL 17.12.0.002 image ran Bookey migrations through 028. Realtime v2.177.1 initialized its own 98 tenant migrations. The test used synthetic signed JWTs and a minimal local Auth schema. It exercised the actual Realtime server and private WebSocket delivery. It did not call hosted Supabase or run live Auth or Storage.

- PostgreSQL image index `sha256:0b64586fb84124b9070525a6528616594a1aa84a75d84cd4c3d43acc8de3ba92`
- Realtime Linux amd64 manifest `sha256:2474004957321cafbb5fb879590fec7f31b11047c9d509466f790dbf55884cdc`
- Migration 028 SHA-256 `1b54095d79b270722062ca5625fe5f0da95c9af286e0ab190a681c8478f5342a`

## Observations

One owner and one staff socket each joined two authorized private topics. The listener kept every old channel open, used no reconnect or token refresh and added fresh channels to those same sockets after recovery. Each row below is one synthetic reservation insert, through the normal inventory trigger. For each insert the listener waited for the expected cumulative counts, checked again after one second and required both sockets to remain open. The suspension case allowed the entire negative observation window. All fifteen expected occupancy deliveries arrived. Zero extra deliveries reached old channels.

| Insert | Venue | Change before insert | Only recipients observed |
| --- | --- | --- | --- |
| 1 | A | Both assigned | Owner A, staff A |
| 2 | B | Both assigned | Owner B, staff B |
| 3 | A | Owner removed staff A | Owner A |
| 4 | B | Retained assignment | Owner B, original staff B |
| 5 | B | Owner disabled staff | Owner B |
| 6 | B | Owner enabled staff | Owner B, fresh staff B |
| 7 | B | Administrator suspended business | None |
| 8 | A | Administrator reinstated business | Fresh owner A |
| 9 | B | Same reinstatement | Fresh owner B, fresh staff B |
| 10 | A | Owner granted A again | Current owner A, newly granted staff A |

The [database regression](../../../tests/db/booking-access.test.mjs) exercises recipient selection, topic retirement, grant restoration, private RLS and the trigger with an in-database transport fixture. Run `node --test tests/db/booking-access.test.mjs` for that regression. The independent service check above required the pinned containers. Both containers, temporary volumes, internal network and temporary credentials were removed after the run.

## Credential corrections

The [production browser test](../../../tests/integration/business-access-browser.test.mjs) simulated Auth returning HTTP 422 with `email_exists` for a fictional address. The portal withdrew only the unissued request, returned HTTP 409 and left no pending roster entry. Original and retry requests both returned the same generic conflict message. The original user signed in again. The owner corrected the address and successfully submitted the invitation.

At 360 px the browser held the successful HTTP response after the server committed. The owner closed Staff access. The reply arrived and the owner reopened the panel. The password card count was zero. The owner could explicitly reissue and dismiss a fresh card. A separate interrupted Auth create remained pending and recovered on retry. No credential, customer data, topic key or private document appears in this evidence.
