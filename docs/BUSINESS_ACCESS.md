# Business access trace

[WO06B-1](../ops/sprints/V2-WO-06B-1.md) · [Seven-role contract](../ops/sprints/V2-WO-06B.md) · [Review evidence](../ops/evidence/S-05-business-access/README.md)

| Operation | Business Owner | Manager | Scheduling Staff | Restricted Staff |
| --- | --- | --- | --- | --- |
| Calendar | All own venues | Assigned | Assigned | Assigned, limited |
| Create, move, cancel, check in, complete | Own | Assigned | Assigned | Denied |
| Supplied contact, notes and reasons | Own | Assigned | Assigned | Denied including drawer history |
| Venue profile, prices, add-ons and maintenance | All own | Existing assigned venues, including resources and photos | Hours and maintenance only | Denied |
| Booking collection or refund | Own | Denied | Denied | Denied |
| Subscription statements and invoices | Own | Denied | Denied | Denied |
| Issue, settle or reverse subscription invoice | Denied | Denied | Denied | Denied |
| Issue or rotate original business credentials | Denied | Denied | Denied | Denied |
| Invite, edit, disable, enable or reissue staff | Own staff only | Denied | Denied | Denied |
| Change business lifecycle | Denied | Denied | Denied | Denied |
| Change platform roles, League or flags | Denied | Denied | Denied | Denied |

The owner retains venue creation, registration files and deposit preferences. A single staff member may manage one venue and have limited calendar access at another. Restricted calendars retain existing operational figures. They omit customer identity, free text, payment entries and staff actions.

## How to verify

- [Upgrade and races](../tests/db/business-access.test.mjs) start with a booking and mixed legacy permissions through 026. Separate transactions wait on each other's locks. The test checks both commit orders, a second read and write, operation reuse, audit correlation, credential expiry, financial denial, Storage and private channel predicates.
- [Production HTTP and Chromium](../tests/integration/business-access-browser.test.mjs) register two businesses using Mock Auth. All four roles attempt the staff, payment, billing and administration boundaries. Manager and Scheduling Staff both create, move and cancel. Scheduling Staff checks in and Manager completes. Restricted attempts fail. Manager edits profile, price and add-ons. The browser uses one open session across reassignment, disable, enable and administrator suspension. The owner recovers an interrupted invitation by keyboard.
- [Direct grants](../tests/db/rls.test.mjs) and [private relations](../tests/db/portal-policies.test.mjs) cover raw table access. [Existing invoice cases](../tests/db/subscription-invoices.test.mjs) cover owner reads and staff denial. Business callers fail the platform-only actions. Future League, flags, view-as, platform roles and MFA have no new endpoints or live coverage here.

## Credential recovery

Open **Staff access** in the business workspace. Assign at least one venue and give a reason. Hand over the generated password privately once. If Auth is interrupted, refresh the roster, select the pending person and retry issuance. An occupied email withdraws only the unissued request. Correct the address before inviting again. Closing the disclosure dismisses any in-flight handover. A completed request never redisplays the password. Use reissue after loss or expiry. Reissue invalidates the prior credential epoch, including current signed sessions. Existing staff without a portal-issued identity keep their assignments and can be disabled or edited. The portal cannot reset an unrelated Auth identity.

Each owner command records its request, actor, staff target and reason. Reusing the same request with different details fails. A stale revision requires refreshing the roster. Disabled memberships keep their venue choices for explicit re-enablement. A suspension preserves that separate disabled state.
