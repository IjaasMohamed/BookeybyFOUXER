# WO-07A · Customer identity, private history and rebooking

**ACCEPTED.** The corrected `59e6dd1` and merged `b304981` have matching trees. [Review](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/40#issuecomment-7770048397) · [Submitted checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49084986714) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49290649932)

This work started from accepted governance on main `50a27b86f930acb25c9283b6f4fe2be108efdf1c`. [Governance verdict](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/39#issuecomment-7667670237) · [Main checks](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/49078207338) Branch `sprint/S-06-customer-account`. [Parent scope](V2-WO-07.md) · [Owner directive §5.6–5.7](../owner/V2_MASTER_DIRECTIVE.md)

## Objective and context

A guest can keep booking without an account, or explicitly create a verified customer account and attach a booking they control. The customer then has a private, useful workspace for bookings, favourites, profile and security. Reuse existing Supabase Auth, ticket/manage endpoints, server quotations and current authorization checks. Do not replace the working business/admin login or weaken tenant policies.

Read the accepted booking capability contract, portal identity implementation, account lifecycle and all migrations before extending them. Use existing component patterns and original Bookey branding. New customer routes must have clear entry points from public navigation and the booking ticket.

## Identity and account contract

- Support optional verified sign-up, sign-in, sign-out and account recovery through the documented Supabase Auth adapter. Read current official Auth documentation before choosing or changing its flow. Customer registration cannot create a business membership, platform role or privileged claim. Roles never derive from editable user metadata.
- Keep provider-backed identity distinct from a venue-supplied name/contact and from the local guest MockMailbox. A local mock may implement the provider contract for CI only; it cannot create a verified hosted-account claim. Missing hosted delivery/configuration yields a clear unavailable or pending state.
- The server must validate identity and current account/session state before private reads and mutations. Raw decoded JWTs and browser session objects are not authorization. Invalid/expired/revoked sessions fail closed; profile edits cannot restore a blocked account. Auth logout can leave an access JWT usable until expiry: enforce the promised Bookey revocation boundary server-side and test an already-issued token after logout/revocation.
- Limit recovery and sign-up requests, use non-enumerating responses, fixed trusted callback origins and safe local return paths. Reject open redirects and replayed/expired confirmation or recovery codes. No email, OTP, password, refresh token or booking capability in logs, public URLs, screenshots or analytics.
- Store only necessary profile fields: a bounded display name, optional supplied phone with an explicit verification status, supported language and notification preferences. Changing a contact never silently marks it verified or transfers historical bookings. Do not invent date-of-birth, address or demographic requirements.

## Explicit guest-booking claim

A successful claim requires both the currently verified customer identity and a valid capability for that exact booking. Show a deliberate “Add this booking to my account” action. Matching an email, phone, name or guessed booking number is never sufficient.

1. Validate the capability using the existing constant-time/private lookup path; do not expose it in account lists.
2. Serialize on the booking, recheck identity/account state, and record one immutable ownership claim and audit event. A repeat by the same account is idempotent; a different account is denied, including concurrent attempts.
3. Keep original creator, supplied details, channel, money, guest capability and history unchanged. Claim failure leaves guest access working. Account deactivation does not grant the booking to another account.
4. Registered-customer creation can associate the current verified actor directly through the same server-owned relationship. Never accept an arbitrary customer ID from the browser.
5. Claim response recovery must reuse the operation identity. A negative lookup is not proof that an earlier request cannot still commit.

## Customer workspace

- Upcoming, past and cancelled history with bounded pagination, deterministic ordering and explicit filters. Explain classification using current booking/attendance states and Colombo time; show completed and no-show accurately. No synthetic rows when empty.
- Open own ticket, policy-authorized management and a downloadable/printable receipt using an authenticated scoped route. The original immutable quote, collections and refund-pending history remain visible. Another account cannot substitute a booking ID to obtain a capability or private receipt.
- Rebook preselects the venue/resource and appropriate search context, obtains current availability and a new server quote, and requires confirmation. It neither duplicates the old reservation nor copies a past price/payment.
- Save/remove favourite published venues idempotently. Hidden, suspended or deleted listings cannot expose private details or be booked from an old favourite; preserve a useful unavailable state where appropriate.
- Profile/language and security pages work. Show only actual session information available through the adapter, not invented device/location details. Provide current-session sign-out and sign-out-all with documented effects and failure states. Changing sensitive credentials requires the provider's actual reauthentication/recovery flow.
- Reviews and notifications sections are clearly linked to their queued implementations (WO-07B/08B); do not claim these sections complete with fabricated content. Export/delete controls lead to an explicit pending privacy workflow until WO-09B implements it. Report that boundary.
- Private pages and responses use no-store and no indexing; clear account-specific browser state on account switch/logout while preserving separately held guest capabilities according to their existing contract. Never put private pages into the later PWA cache.

## Required evidence

Real PostgreSQL tests must cover two customer accounts, two unrelated businesses, owner/manager/staff/admin roles and unauthenticated access for each new relation/RPC. Enable RLS and explicit grants on every new table. Test both direct policies and the actual app role; a privileged fixture connection alone proves no isolation.

Prove concurrent claims produce one owner; same-account retry returns the same result; wrong/expired capability and contact-only claims fail; supplied contact remains unverified; revoked existing tokens cannot mutate; profile/claim and logout races cannot restore access. Test pagination boundaries and account deletion/blocked-account behavior without deleting financial history.

HTTP tests cover input/tenant/user tampering, callback redirects, CSRF/origin, rate limits, token/capability redaction, no-store, recovery replay and unauthorized receipt/claim/history. Provider tests use a named mock with no real email sent.

Browser journeys: guest ticket → optional verified account → explicit claim → history → manage/receipt → fresh rebook; two-account denial; favourite unavailable after suspension; profile save; account switch and logout-all. Test 360px/desktop, both themes, keyboard/focus, axe and reduced motion. Inspect no private data in console/URL/cache. Capture every new screen under `ops/evidence/S-06-customer-account/` (maximum 2,000,000 bytes including manifests).

## Delivery and limits

Report `ops/reports/V2-WO-07A.report.md`; update architecture, progress, requirement trace and integration status. Exact reviewed-head CI and actual captures are required. State local mock tests and hosted Auth verification separately. No paid identity provider, real messages, customer launch, final legal approval or real-account erasure.

Official references checked 11 December 2026: [Supabase sessions](https://supabase.com/docs/guides/auth/sessions), [server-side Auth](https://supabase.com/docs/guides/auth/server-side/advanced-guide), [production checklist](https://supabase.com/docs/guides/deployment/going-into-prod). Recheck current methods when implementing.

For this handoff, retain the verified session and current-rights checks from the governance baseline. For customer confirmation and recovery, name the provider and delivery fixture in each result. Keep real mail and the protected pilot outside the software run. The current Supabase references cover session invalidation, password recovery and private response caching. [User sessions](https://supabase.com/docs/guides/auth/sessions) · [Password-based Auth](https://supabase.com/docs/guides/auth/passwords) · [Server-side Auth](https://supabase.com/docs/guides/auth/server-side/advanced-guide)
