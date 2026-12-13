STATE: READY_FOR_REVIEW

# WO06B · Seven-role governance

[Contract](../sprints/V2-WO-06B.md) · [PR #39 checks](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/39/checks) · [Authenticator results and gates](V2-WO-06B-4.report.md) · [WO06A reconciliation](V2-WO-06A.report.md)

## DONE

- Applied current business membership, per-venue assignments, platform roles and elected authenticator assurance to the existing private workspaces.
- Retained the singleton administrator, assigned Support cases and actor-bound read-only view across sign-out and challenge.
- Reconciled the original role decisions below with the executable paths and accepted evidence.

## Effective permissions

“Own” means the current business. “Assigned” means the current venue grant for staff or open case for Support. “View” means the administrator’s audited read-only calendar. It blocks mutations and factor management until exit. Each role can manage only its own authenticator outside view mode. Password change comes first for issued credentials.

| Operation | Business Owner | Manager | Scheduling Staff | Restricted Staff | Super Admin | Finance | Support |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Calendar | Own | Assigned | Assigned | Assigned, limited | View | No | Assigned case only |
| Create, move, cancel, check in, complete | Own | Assigned | Assigned | No | No | No | No |
| Booking contact and notes | Own | Assigned | Assigned | No | No in view | No | Assigned callback only |
| Venue, resources, pricing, add-ons, hours | Own | Assigned existing venues | Hours and maintenance | No | Listing decision only | No | No |
| Photos and registration documents | Own | Assigned photos | Read assigned photos | Read assigned photos | Authorized review | No | No |
| Booking cash and refunds | Own | No | No | No | No | No | No |
| Subscription statement, invoice and print | Own | No | No | No | Yes | Yes | Assigned status only |
| Issue, settle, reverse, void subscription invoice | No | No | No | No | Yes | Yes | No |
| Issue or rotate business credentials | No | No | No | No | Yes | No | No |
| Invite and change staff | Own staff | No | No | No | No direct grants | No | No |
| Suspend, revoke, reinstate business | No | No | No | No | Yes | No | No |
| Platform assignments and case routing | No | No | No | No | Yes | No | Assigned cases only |
| Listing moderation, publish, flags, scoped audit/export | No | No | No | No | Yes | No | No |
| Receive announcement and calendar shortcut | Own | Own | Own | Own | No | No | No |
| Elect, verify and remove authenticator | Self | Self | Self | Self | Self | Self | Self |

League administration, customer review data and expanded publishing belong to later orders. No general-purpose flag or League grant is implied. See [business details](../../docs/BUSINESS_ACCESS.md), [platform paths](../../docs/PLATFORM_ACCESS.md) and [controls](../../docs/PLATFORM_CONTROLS.md).

## TESTS and original evidence

| Material operation and code | Executable coverage | Original record |
| --- | --- | --- |
| [Calendar, contact and check-in](../../src/lib/portal/calendar.ts), [create and move](../../src/lib/portal/owner-operations.ts) | [Assigned venue SQL and races](../../tests/db/business-access.test.mjs), [browser and HTTP](../../tests/integration/business-access-browser.test.mjs) | [Four roles](../evidence/S-05-business-access/README.md) |
| [Profile and pricing](../../src/lib/portal/configuration.ts), [uploads](../../src/app/api/portal/media/route.ts), [staff](../../src/lib/portal/staff.ts) | [Configuration SQL](../../tests/db/configuration.test.mjs), [staff SQL](../../tests/db/business-access.test.mjs), [production portal](../../tests/integration/business-access-browser.test.mjs) | [Staff grants and channel revocation](../evidence/S-05-business-access/revocation.md) |
| [Booking money](../../src/lib/portal/calendar.ts), [billing](../../src/lib/portal/billing.ts), [print](../../src/app/business/invoices/%5Binvoice%5D/print/route.ts) | [Ticket SQL](../../tests/db/ticket-payments.test.mjs), [settlement](../../tests/db/settlement.test.mjs), [Finance browser](../../tests/integration/platform-access-browser.test.mjs) | [Invoices](../evidence/S-05-invoices/README.md), [settlement](../evidence/S-05-settlement/README.md) |
| [Issuance and forced change](../../src/lib/portal/accounts.ts), [lifecycle](../../src/lib/portal/lifecycle.ts) | [Accounts](../../tests/db/portal-accounts.test.mjs), [lifecycle](../../tests/db/portal-lifecycle.test.mjs), [session and QR](../../tests/integration/portal-browser.test.mjs) | [Activation](V2-WO-06A-1.report.md), [real disposable Auth](../evidence/S-05-authenticator/service.txt) |
| [Platform roles, Support and view](../../src/lib/portal/platform.ts) | [Role SQL, settlement race](../../tests/db/platform-access.test.mjs), [browser and HTTP](../../tests/integration/platform-access-browser.test.mjs) | [Platform access](../evidence/S-05-platform-access/README.md) |
| [Moderation, announcement, feature](../../src/components/portal/platform-controls.tsx), [CSV](../../src/lib/portal/audit-csv.ts) | [SQL](../../tests/db/platform-controls.test.mjs), [browser download, replay and guest holds](../../tests/integration/platform-controls-browser.test.mjs) | [Controls and redacted export](../evidence/S-05-platform-controls/README.md) |
| [First-change recovery and destination rotation](../../supabase/migrations/20261213003300_assurance_recovery.sql) | [Owner and staff recovery, stale tabs, logout outage and late administrator reads](../../tests/integration/authenticator-browser.test.mjs), [private socket listener](../../tests/integration/occupancy-listener.mjs) | [Browser receipt](../evidence/S-05-authenticator/browser.txt), [Auth and Realtime receipt](../evidence/S-05-authenticator/service.txt) |
| [Authenticator actions](../../src/lib/portal/authenticator.ts), [verified claims](../../src/lib/portal/server.ts), [private access and occupancy](../../supabase/migrations/20261213003200_authenticator.sql) | [Current session SQL](../../tests/db/authenticator.test.mjs), [role withdrawal and view recovery](../../tests/integration/authenticator-browser.test.mjs), [real service](../../tests/integration/authenticator-service.mjs) | [Masked originals](../evidence/S-05-authenticator/README.md) |

Accepted work carries its original evidence from [#35](V2-WO-06B-1.report.md), [#36](V2-WO-06B-2.report.md) and [#37](V2-WO-06B-3.report.md). The [current run](V2-WO-06B-4.report.md) rechecks those boundaries with the new session contract. Evidence is split by work order as directed in each slice. The four directories are individually below 2,000,000 bytes.

## RISKS AND NOT RUN

Hosted Auth, object access, live Broadcast and release verification remain outstanding. The protected pilot stays on 024. No customer publication or production change. Independent Tech Lead review and merged-main parity remain pending.

## OWNER ACTIONS

None for code review. Existing provider and release approvals remain separate.
