# Optional customer accounts · WO-07A

Use **Account** in public navigation or **Add this booking to my account** on a guest ticket. Guest checkout stays available separately. The ticket action opens a review step. Saving requires a second, deliberate action with a verified account and the matching guest proof. A signed-in person may also opt in at confirmation.

## Identity and delivery

- Unset `BOOKEY_CUSTOMER_AUTH` disables account operations. `mock` requires loopback HTTP, loopback Auth and portal PostgreSQL, fictional domains and no Vercel binding. Tests use the installed Supabase client against [MockAuth](../tests/integration/mock-auth.mjs) and its private MockCustomerMail. Guest MockMailbox accepts only the guest challenge. Neither fixture establishes hosted identity or inbox delivery.
- The unverified hosted mode `supabase-otp` requires an approved HTTPS `BOOKEY_PORTAL_ORIGIN`, an allowlisted /account callback, HTTPS `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, the existing portal and booking database roles and `BOOKEY_BOOKING_SECRET`. Require email confirmation, six-digit code-only signup and recovery templates using `{{ .Token }}`, controlled SMTP and verified ingress before enabling. No return URL from a request is accepted. Without trusted ingress, clients share the network limit. Per-address and network counters use separate keyed digests per action.
- Signup and recovery requests return a generic pending response. Only provider confirmation or password sign-in establishes a session. A recovery code creates a request-local provider session to update the password. If the first provider confirmation reply was lost, recovery may initialize the verified profile under the same eligibility checks. It cannot admit a session, resurrect a disabled profile or enroll a privileged user. Provider outages and unconfirmed exchanges are reported separately from invalid codes and credentials. Old Bookey sessions are revoked first. A failed password change requires a new code or a fresh sign-in. No credential, booking proof or email belongs in a URL.
- The [server adapter](../src/lib/customer/server.ts) uses Auth getUser on the presented token before reading claims. The [POST endpoint](../src/app/api/customer/route.ts) checks the exact origin and host, a strict body and a session-bound scope for private commands. The access cookie is HttpOnly, SameSite Strict and Secure on HTTPS. Sign in again at expiry. Refresh tokens stay out of persistent storage.
- [Migration 034](../supabase/migrations/20261213003400_customer_accounts.sql) checks the confirmed identity, current role exclusions, Auth session and assurance, enabled profile and admitted session. The profile lock orders claims, edits and sign-out. Local or all-session revocation commits before provider sign-out. Even on upstream failure, old tokens lose the corresponding Bookey rights. A provider warning means upstream sign-out remains unconfirmed. Retry a failed Bookey request before assuming access ended.
- Private pages and responses use no-store and noindex. Keep them out of future offline caches. The account rechecks on focus, authorization failure and a 15-second timer. A transient session failure removes private content and offers a retry. Successful revalidation of the same session reopens the ticket and preserves pending operation keys. Tabs signal account changes and clear private state. An open checkout with a selected account requires an explicit guest or new account choice after sign-out or switching. The original hold and confirmation key remain in place. Guest ticket proofs retain their independent lifetime.

## Booking and payment integrity

The server hashes the guest proof for the existing private ticket lookup, locks the matching reservation and rechecks eligibility. The immutable claim is the audit event. One booking has one owner and one operation receipt. The pending operation survives a lost reply and reload. A missing history row never authorizes a replacement operation. Blocking or removing an identity leaves the claim and financial history intact. Neither the browser nor a supplied contact chooses the owner.

From 034 onward the original server quote is captured separately at initial ticket issuance. Earlier bookings explicitly indicate a missing snapshot. Current prices, collections, offline refunds and pending obligations use the existing ledger and policy. The private receipt download contains no management proof. Rebooking selects the same published resource and starts a new search, hold, quote and confirmation.

## Requirement trace

[Scope](../ops/sprints/V2-WO-07A.md) · [PostgreSQL](../tests/db/customer-account.test.mjs) · [HTTP](../tests/integration/customer-http.test.mjs) · [Browser](../tests/integration/customer-browser.test.mjs) · [Evidence index](../ops/evidence/S-06-customer-account/README.md)

| Owner requirement | Implementation | Verification and boundary |
| --- | --- | --- |
| 5.6 view, modify, cancel | [Private ticket and management](../src/app/manage/manage-booking.tsx) | Browser move, HTTP cancellation with collection and pending refund, PostgreSQL isolation. Venue policy still applies. |
| 5.6 receipt | [Ticket](../src/components/booking-ticket.tsx) and authenticated receipt action | Browser JSON download, HTTP owner and foreign access, print control. Physical printing untested. |
| 5.6 rebook | [Reservation](../src/app/reserve/guest-hold.tsx) | Browser verifies changed price, new ID and no carried collection. |
| 5.7 identity and claim | [Access](../src/app/account/access.tsx) and [claim](../src/app/account/bookings.tsx) | MockAuth and MockCustomerMail confirmation, PostgreSQL competing accounts, browser retry after a lost success. Hosted Auth pending. |
| 5.7 history | [Bookings](../src/app/account/bookings.tsx) | PostgreSQL page boundaries and deterministic order. Cancelled first by state, past by completion, no-show or elapsed end, otherwise upcoming. Display in Colombo time. Five per page. |
| 5.7 favourites | [Save](../src/components/customer-actions.tsx) and bookings panel | HTTP idempotency and visibility, browser suspension and removal. |
| 5.7 profile, language and security | [Workspace](../src/app/account/workspace.tsx) | Optional unverified phone, display name, language and preference. Browser save, account switch and logout-all. HTTP MockAuth and MockCustomerMail recovery and stale-token denial. Translation pending. |
| 5.7 reviews and notifications | Privacy & updates | Browser checks the pending UI. Reviews and League WO-07B, inbox and transport WO-08B. |
| 5.7 privacy | Privacy & updates | Export and deletion show pending WO-09B. No requests submitted, real data exported or accounts erased. |

Checked installed auth-js 2.120.0 and official Supabase sources for [sessions](https://supabase.com/docs/guides/auth/sessions), [passwords](https://supabase.com/docs/guides/auth/passwords), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [server-side caching](https://supabase.com/docs/guides/auth/server-side/advanced-guide). Hosted verification, protected pilot and publication are separate gates.
