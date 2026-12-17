# WO-09B · Customer privacy

## Controls and proof

| Entry | Enforcement | Replay |
| --- | --- | --- |
| Footer → Policies, admin → Review drafts | [041](../supabase/migrations/20261217004100_privacy.sql) keeps immutable drafts and approval/publication records. Only the latest published text is public. Before approval, each section reports the gap. Approval and publication require an administrator and an explicit disposable DB switch. | [SQL](../tests/db/privacy.test.mjs), [browser](../tests/integration/privacy-browser.test.mjs) |
| Reserve → review terms → confirm | Shared publication lock and a confirmation trigger require the displayed edition when published. First publication and replacement during an open hold both require [in-place review and fresh acceptance](../tests/integration/privacy-terms.test.mjs). The original time, total and operation key survive. Tickets read the immutable agreement. Pre-publication bookings have no invented agreement. | [HTTP units](../tests/unit/booking.test.ts), SQL and browser |
| Account → Profile or Privacy & updates | Verified account plus revision and policy compare-and-set. Edits never claim bookings. Essential inbox notices are separate. Marketing and analytics default off. A material privacy change resets both and requires review. A wording change keeps choices. Version zero means no published policy. | SQL and [outbox](../tests/db/notifications.test.mjs) |
| Account → Privacy requests | [042](../supabase/migrations/20261217004200_private_files.sql) checks verified Auth, live session, account state, actor, session ID and profile revision. Six starts in ten minutes per account. Start within five minutes of authentication. Confirm once and download once within two minutes or the remaining freshness window. Reload status after an interrupted operation. Issued means the server authorized the response. Only the browser test verifies a saved file. | [HTTP](../tests/integration/privacy-http.test.mjs) and browser |
| Unclaimed ticket → Guest booking export | The original capability, matching email and phone digests, a fresh session-bound code, five-minute expiry, attempt and ingress limits are required. Consume the code once. Earlier tickets without the email binding need support. | HTTP |
| Admin → Privacy requests | [043](../supabase/migrations/20261217004300_reviewed_deletion.sql) locks the person, case and ordered reservations. A transaction checks obligations before removing eligible references. Rollback records a retry state. A repeated completed operation makes no changes. Only the admin may assign or process. Support reads its assigned status without customer details. Finance and venue staff have no access. | SQL and browser |

## Inventory and retention decisions

These are operational reasons for retaining data. Legal bases, periods and processor obligations await Owner and legal review.

| Class | Purpose and recipients | Control owner | When policy is unset or completion is requested |
| --- | --- | --- | --- |
| Profile, unverified phone, preferences, favourites | Account personalization and independent optional choices | Customer, platform | No automatic expiry. On eligible completion blank profile and contact, remove favourites, disable choices and access. |
| Sign-in and guest proof | Supabase Auth identity, application sessions, OTP and private ticket recovery | Platform security | Auth account remains external. Application sessions are revoked. Remove matching guest bindings, challenge, ticket, contact and IP hashes and creation payload. Historical claim UUIDs remain restricted. |
| Booking, attendance, collection, refund, invoice and dispute records | Venue operations, reconciliation and case decisions | Venue owner and platform finance | Preserve amounts, references, event sequence, staff history and settlement. Open bookings, refunds, outstanding balance, unsettled delivery and disputes block processing. Desk-supplied contacts without verified account ownership stay separate. |
| Reviews, moderation and points | Public verified-player projection and restricted dispute history | Platform moderation | Disabled profile removes public eligibility. Original review versions and moderation operations remain restricted. No live benefits. |
| Marketing and essential messages | Inbox and existing delivery worker | Platform operations | Recheck preferences before optional dispatch. Disable pending jobs on completion. No optional tracking provider, analytics cookie or browser identifier exists to clear. No external sends in tests. |
| Agreements, requests, choices and audits | Proof of version, purpose, decision and time | Platform administrator | Preserve restricted history. No exported file is stored. The response includes up to 100 items per category. No credentials, staff notes, delivery addresses or fraud signals. JSON only. A saved copy is under the recipient’s control. |
| Retention, backups and processors | Profile closure after settlement, accounting preservation, recovery and provider obligations | Owner | Unset rules block closure. Demo rules version the profile period in days after cleared obligations are reviewed. Accounting and audit expiry remain unconfigured. Hosted Auth, storage, delivery, logs and backup recovery/deletion are UNVERIFIED. |

Runtime roles cannot set the disposable rehearsal switch. The two-step admin action affects only an eligible account in an explicitly enabled fixture with demo bookings. The review queue shows up to 100 cases. Over 100 linked bookings requires manual review. No production deletion job is installed. Private API responses bypass service worker storage. A capability on a previously saved device needs online authorization.

## Review status on 17 December 2026

The [parent checkpoint](../ops/sprints/V2-WO-09.md) reports [Gazette 2498/16, page 1](https://documents.gov.lk/api/content-file-proxy?file=%2Fextra-gazette-content%2F2498-16_E_1785745588.pdf#page=1) setting 1 January 2027 for sections 2 and 3 and Parts I and III only. Its [DPA summary](https://www.dpa.gov.lk/Background) records no appointed dates for Parts II, IV and VII as of 16 November 2026. On 17 December the Developer retried those two sources and the [later Gazette index](https://www.documents.gov.lk/view/egz/egz_2026.html). All three returned proxy 403. Independent currency is UNVERIFIED. Recheck before release. No compliance determination was made.

| Material | Status and required review |
| --- | --- |
| English | Draft. Owner and legal review needed for exact privacy, booking and cancellation, merchant, cookies, fees, refund handling, processors, retention and requests. Fictional approvals apply only inside tests. |
| සිංහල | Generated interface draft. Native review needed for choices, status, withdrawal, warnings, accessibility and all legal translations. |
| தமிழ் | Generated interface draft. Native review needed for the same interface and legal material. |
| All three | [Inventory](COPY_INVENTORY.md) measures candidates. Admin details, explanatory copy, some errors and blocker reasons use English. Published document bodies are English only. Keyboard, layout and automated axe results do not establish translation accuracy. |
