# Notifications, requests and publishing · WO-08B

[Work order](../ops/sprints/V2-WO-08B.md) · [Migration 037](../supabase/migrations/20261217003700_notifications.sql) · [Worker](../scripts/notification-worker.mjs) · [HTTP contract](../src/lib/messages.ts) · [Evidence](../ops/evidence/S-06-notifications/README.md)

## Who can see an update

| Source and purpose | Audience and current check | Availability |
| --- | --- | --- |
| §5.5 and §6.7 · Confirmation, approval, move, cancellation and closure | Verified [claim](CUSTOMER_ACCOUNT.md) holder, owner and staff currently assigned at the venue. Only overlapping reservations on the closed resources get the keep notice. | Same commit. A later guest claim attaches the current events. Old entries stay labelled as history. No contact, QR, OTP or management capability in the queue. |
| Refund review pending | Verified claimant and current owner only. No staff copies. The [ledger](../supabase/migrations/20261211001700_ticket_payments.sql) determines the current amount in each authorized inbox. | A cheaper move or cancellation may open a review. Partial returns update the same prompt. Full settlement hides it and blocks delivery, including leased work. Booking history remains. |
| Booking reminder | Same scope. Recheck current confirmed slot, attendance, start and replacement event. | One hour before the saved UTC start, or immediately for shorter lead times. Ends at start. Moving replaces the reminder. Cancellation removes it. |
| §6.4 · [Invoice](SUBSCRIPTION_BILLING.md) issue, settlement, due, grace, grace ended | Current owner only, including businesses with no venue. Recheck invoice scope, policy, date and balance for scheduled prompts. | Issue and ledger events immediately. Existing evaluation emits each stage once. Effective dates use Colombo midnight. No changes to payment or delivery receipts. |
| Business status | Enabled owners. Check again after membership blocking or reinstatement. | Historical status is private. Only current status can reach a transport. Suspended users cannot open the centre. |
| Optional updates | Customer profile preference defaults off. A new opt-in records a preference and a synthetic optional update. Opt-out supersedes it. | No campaigns. No inferred permission for marketing, and no live provider. Necessary notices continue independently. |
| §7 · Business announcement | Active selected membership, latest published decision and current visibility window. | In-app only. No external jobs. Staff assignments still restrict venue data. |

Customers open **Privacy & updates**. Business users select a venue and open **Notifications and support**. Ten entries per page, current-scope unread totals, one/all read actions and filters. Each detail reuses the private ticket, calendar or invoice endpoint. The ticket’s manual WhatsApp composer includes the brand, venue, Colombo time and state only. It opens on deliberate action and records no send.

[Migration 038](../supabase/migrations/20261217003800_refund_review.sql) restores outstanding reviews in-app on upgrade. Amounts, collection history and payment references stay out of the event and provider payload. The booking lock orders dispatch against settlement. A mock that has already accepted a request cannot be recalled. The notice asks for offline review and offers no payout guarantee.

## Disposable worker runbook

1. Run `node --test tests/db/notifications.test.mjs`. The harness installs a private clock, two independent PostgreSQL sessions and named memory-only Mock transports. No URL, login, scheduler or live transport is provisioned by the migration.
2. For a local harness, supply an autocommit client restricted to `bookey_notification_job` and call `tick(client, adapters, 25)`. Only fixture administrators can install routes. Unconfigured email, SMS and WhatsApp produce disabled copies. Enabling a mock never flushes existing disabled copies.
3. A tick claims at most 25 due jobs, one transaction at a time with skip-locked selection. The 30-second lease token fences old workers. A durable arm precedes dispatch. During dispatch, lock and recheck the route, identity, preference, membership, assignment and source before the synchronous effect. The only payload fields are job key, kind, version and channel. Statement timeout is three seconds.
4. The inbox is independent of provider work. External jobs progress from queued through processing to suppressed, disabled, failed or accepted. Acceptance gives no delivery receipt. A definitive failure backs off 30 then 60 seconds, then dead-letters on attempt three. **Delivery health** exposes correlation, attempt, channel, time and category to Super Admin. Retrying a dead job records the actor and reuses the key.
5. After a lost acknowledgement, let the lease expire. MockKeyed uses the same provider instance and key across worker restarts. MockOnce becomes unknown with automatic and manual resend blocked. Check the correlation against independent provider records before considering a future resolution. Never infer receipt or retry an unsafe unknown. A complete tick records a heartbeat. Absent is unknown, older than two minutes is stale. The admin view is a snapshot of the latest check and up to 25 open issues.
6. A live adapter would need provider-specific durability, contact authorization, independent receipt validation, monitoring, retention rules and Owner approval. The synchronous mock boundary cannot be used for real network I/O.

## Requests and content

[Booking support](../src/components/messages.tsx) opens the existing [assigned queue](PLATFORM_ACCESS.md). A customer needs a current claim. Business writes require owner or scheduling rights. Only the opener sees their ten latest requests per booking, public replies and resolution status. Assigned Support can add a reply or private note against the current assignment revision. The thread holds 40 entries of 500 characters each. The audit includes actor, case, time and category. An old screen clears on the next poll. The server rejects stale reads and writes immediately.

Super Admin uses [platform controls](PLATFORM_CONTROLS.md) to preview the saved draft for a business or venue. Each decision records actor, revision and time. Twenty recent revisions are shown. Announcements use both UTC endpoints or a seven-day default, at most 90 days, with an exclusive end. An existing untimed publication expires seven days after recording. The calendar shortcut defaults off and confers no authority.

Homepage and destination spotlights allow plain text, one existing pitch image and required alt text. No HTML, uploads, client URL or redirect input. The gateway constructs a venue route from a listed resource and rechecks approval, owner visibility, moderation and lifecycle on every uncached read. Public rehearsal requires a private disposable fixture row absent after migration. There is no app grant to change this gate. Real publication stays disabled.
