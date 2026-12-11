# Controlled guest delivery preview (not a customer launch)

This optional transport changes no booking, tenant, payment or migration policy.
It is disabled outside an existing protected Vercel Preview. Do not set these
variables for Production, broadly scoped Preview deployments or local tests.
Do not relax Vercel protection to test a reservation.

In a reviewed non-production branch, verify the application scope, exact
Supabase project and recent backup/restore evidence before a separate rehearsal
approval. Verify provider account and sender-domain ownership and check cost
limits before creating anything. In the existing Resend dashboard, create a
new dedicated Bookey rehearsal key with **Sending access**, restricted to the
one verified sender domain. Do not reuse an existing integration, shared, or
live key, and do not grant full access. Record its non-secret rehearsal label
and the operator who will revoke it. Keep the value only in Vercel's
branch-scoped server-side secret store. No key value, OTP, receipt ID,
recipient, or customer data belongs in evidence/logs.
[Resend API key management](https://resend.com/docs/dashboard/api-keys/introduction)

Set only on the branch-scoped protected Preview after approval:

- BOOKEY_EMAIL_PROVIDER=resend-preview
- BOOKEY_EMAIL_RESEND_API_KEY=<sending-only secret>
- BOOKEY_EMAIL_FROM=<verified sender address, no display name>
- BOOKEY_EMAIL_PREVIEW_RECIPIENT=<one owner-controlled inbox>
- Leave BOOKEY_MOCK_MAILBOX absent. Vercel supplies VERCEL and VERCEL_ENV.

Prerequisites: known Bookey Supabase project, reviewed migrations including
guest verification and trusted pay-at-venue option, TLS connections for the
least-privilege BOOKEY_BOOKING_DATABASE_URL and BOOKEY_PORTAL_DATABASE_URL,
BOOKEY_BOOKING_SECRET, Supabase Auth and Storage bindings, exact trusted origin,
and a synthetic business with explicit opt-in in the rehearsal only. Separate
hosted validation must cover Auth issuance/refresh/revocation, tenant and
private-channel isolation, bucket policy access/denial, and future customer
anti-bot/rate-limit strategy. A production provider is intentionally NOT RUN
and not enabled by this change.

Run the no-network adapter tests with:
  node --test scripts/test-preview-email.mjs

On the protected Preview, test a wrong controlled fixture email (no challenge
or email), then one approved inbox (one delivery, received within the
existing five-minute window). Verify the correct code once, confirm the
synthetic pay-at-venue booking, recover the QR after refresh, check it in at
the same venue, and verify that check-in recorded no payment. Test an expired
challenge and resend policy. If delivery times out after acceptance is possible,
the route returns a generic 503 with `Retry-After: 60` and does not return a new
proof. A late message does not establish usable confirmation. Do not auto-retry,
rotate the challenge early or remove its existing database cooldown. In a
rehearsal, tell the tester to wait at least one minute, then request a fresh
code and use only the latest code accepted by the booking form. Verify that
an immediate manual retry is cooldown-blocked. Record only timestamps and counts.
Provider acceptance alone is not received-inbox proof.

## End the rehearsal and verify revocation (mandatory)

1. On completion, failure, or cancellation, delete the **dedicated rehearsal
   key in Resend** before considering the rehearsal closed. In the provider
   dashboard, verify that the uniquely labelled key is absent from active keys
   and record the revocation outcome and UTC time. Do not send an email or expose
   the old key to verify deletion. If deletion cannot be confirmed, keep
   Preview access restricted and treat cleanup as blocked.
2. Remove the branch-scoped delivery settings from Vercel and redeploy the
   reviewed Preview with the adapter disabled. Verify settings by name only
   and record the newly built deployment ID. Keep access protection enabled.
   Environment changes apply only to new deployments: an old deployment URL
   can still use the old key until the provider revokes it. Removing the
   variable, redeploying, or removing an alias does **not** replace step 1.
   [Vercel guidance on old deployments and secrets](https://vercel.com/docs/environment-variables/rotating-secrets#old-deployments-still-use-the-old-credential)
3. If the rehearsal separately authorized synthetic business activation,
   use the audited off switch and verify the expected status. Do not reset
   the database, delete obligations, rotate a shared key or enable real customers.

## Automated boundary verification

The adapter-only script above is supplemented by `tests/unit/guest-issue.test.ts` and `tests/integration/guest-preview-http.test.mjs`, wired into `pnpm test` and `pnpm test:booking-http`. They exercise the actual issue/route boundary: denied recipients create no challenge or send, Production/mixed/incomplete modes fail closed, success returns only proof plus the HttpOnly cookie, and uncertain delivery returns 503 while real PostgreSQL retains its 60-second resend cooldown.

The HTTP suite uses a test-process preloader that intercepts the fixed provider URL and blocks every other external HTTP request. Credentials, recipient and responses are synthetic; no email is sent. Fixture diagnostics record attempt counts and a boolean outbound-contract result, never OTP/cookie/contact/provider credentials. Its execution result is recorded in the [WO05A report](../ops/reports/V2-WO-05A.report.md). These tests do not activate a provider or replace protected-hosted received-inbox and cleanup proof.
