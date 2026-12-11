# WO-08B · Reliable notifications, support and publishing controls

**DRAFT.** Dispatch after WO-08A acceptance and healthy main. Branch `sprint/S-06-notifications`. [Parent scope](V2-WO-08.md) · [Owner directive §5.5, 6.4, 6.7, 7](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

Customers and businesses receive accurate in-app updates, staff can investigate failures, and authorized FOUXER editors can maintain public content. Persist events with the transaction that causes them. Reuse accepted identity, lifecycle, invoice, role, audit and private-data contracts. A queued or disabled external message is never presented as delivered.

## Transactional outbox and delivery

- Append a bounded, versioned event in the same transaction as eligible booking confirmation/change/cancellation/closure, invoice/grace and relevant lifecycle changes. A rolled-back transaction produces no event. Unique event identities and recipient/channel keys prevent duplicate logical messages.
- Keep event data minimal and scoped. Never persist raw bearer tokens, OTPs, service credentials or reusable management capabilities in a general outbox. Generate any authorized short-lived link through its reviewed private delivery contract.
- A bounded worker claims jobs safely under concurrency, with lease/attempt/backoff metadata, dead-letter handling and audited retries. Expired worker leases can recover. Do not let one failed provider block unrelated in-app events.
- Separate queued, processing, provider-accepted, delivered (only when actual receipt evidence exists), failed, disabled, suppressed and unknown acknowledgement states as appropriate. A provider's accepted request is not proof the customer received it.
- Reuse an event's provider idempotency key when the provider supports it. Simulate a crash after provider acceptance and before database acknowledgement. If a transport cannot deduplicate or query an ambiguous outcome, stop automatic resend and expose reconciliation; do not promise exactly-once external delivery.
- Email/SMS/WhatsApp adapters are default off unless actually configured and authorized. Local test transports are named Mock and make no external calls. Live sending, new provider accounts and paid usage remain separate gates.
- Separate necessary transactional purposes from optional marketing preferences. Record consent/preferences and suppress optional messages after opt-out; never infer consent from account creation. Cancellation and account revocation during worker processing must be rechecked at the send boundary.
- Reminder timestamps use actual booking/invoice UTC data with Colombo display. Moving/cancelling a booking supersedes old reminders. Closing a venue targets only legitimately affected bookings and conveys the actual keep/cancel/reschedule outcome; it never says a refund was paid merely because money is due back.

## In-app centres and manual sharing

Customers see only their notifications; business users see only notifications allowed by their role and assigned venue. Provide bounded pagination, unread count, mark-read/read-all, filters and useful empty/error states. Read state changes are idempotent and cannot mark another user's message read.

Link to the relevant scoped booking/invoice. A link cannot bypass current authorization after suspension, role change or deletion. Sensitive notification previews remain private and no-store.

Provide deliberate manual WhatsApp sharing using approved necessary content and the existing receipt/share contract. Opening the share composer is labelled as a user action, not “sent.” Do not send any real customer messages during development.

## Support and observed health

Create a tenant/customer-scoped support request flow and an authorized FOUXER queue with status, assignment, bounded messages/notes and audit. Distinguish private staff notes from customer-visible replies. Support sees only the minimum information for an assigned or explicitly authorized case; membership in Support never grants blanket booking/contact or finance access.

Display sanitized error/provider-attempt metadata with correlation identifiers, timestamps and actionable categories. Redact secrets, capabilities, contact payloads and untrusted stack details. Health reflects observed checks with last-checked time, stale/unknown/unconfigured states and a defined timeout. Do not invent uptime percentages or “synced and secure” indicators.

## Content, flags and announcements

- Authorized FOUXER editors can draft, preview, publish and archive homepage/destination content and business announcements, with revision checks, version history and actor/time audit. Business staff cannot edit platform content.
- Public projections include only currently published content and approved visible venues. Preserve original brand assets; use actual supplied images/content or visibly labelled synthetic fixtures. Do not publish real partner content without recorded approval.
- Validate links, image references, alt text and rich text; reject active scripts/unsafe URLs and open redirects. Limit upload types and use the established private/public Storage boundary.
- Announcements have an explicit audience, start/end visibility and in-app state. Publishing one does not silently trigger external email/SMS. Feature flags are server-evaluated, scoped and default safe; client-provided flag values cannot enable privileged endpoints.

## Tests and delivery

Real DB/RLS tests cover two customers/tenants and Super Admin/Finance/Support/Owner/Manager/Staff. Verify event atomicity, unique retries, concurrent claims, lease expiry, worker crash/unknown acknowledgement, consent revocation, updated/cancelled reminders, private notification links, scoped case comments and stale CMS revisions.

HTTP tests prove no user/tenant/role bypass, safe input/link rendering, bounded export/list operations, no-store and truthful delivery responses. Mock tests assert the exact allowed data delivered and zero external network sends.

Browser journeys: booking/invoice change → in-app notification → read state → authorized detail; disabled/failed provider shown truthfully; support request → assigned response; content draft → preview → publish/archive and public visibility; announcement audience/expiry. Test 360px/desktop, both themes, keyboard/axe/reduced motion and no sensitive console/URL data.

Capture new screens in `ops/evidence/S-06-notifications/` <=2,000,000 bytes. Report `ops/reports/V2-WO-08B.report.md`, document worker operations/retry limits and update architecture/progress/trace. Full current-head CI is required. Actual hosted workers, provider delivery, consent/legal approval and operational monitoring remain explicitly verified later; no fabricated sent status.
