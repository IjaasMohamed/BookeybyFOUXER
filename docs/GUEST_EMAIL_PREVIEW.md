# Controlled guest delivery preview (not a customer launch)

This optional transport changes no booking, tenant, payment or migration policy.
It is disabled outside an existing protected Vercel Preview. Do not set these
variables for Production, broadly scoped Preview deployments or local tests.
Do not relax Vercel protection to test a reservation.

In a reviewed non-production branch, verify the application scope, exact
Supabase project and recent backup/restore evidence before a separate rehearsal
approval. Verify provider account and sender-domain ownership and check cost
limits before creating anything. In the existing provider dashboard, use a
sending-only credential for the verified sender, as narrowly scoped as
available. Keep the key in Vercel's server-side secret store. No key, OTP,
receipt ID, recipient, or customer data belongs in evidence/logs.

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
challenge and resend policy. For provider error, show the generic unavailable
message, preserve the existing cooldown and never auto-resend. Record only
timestamps and counts. Provider acceptance alone is not received-inbox proof.

Rollback: remove the preview-only mode and redeploy the reviewed preview;
remove the branch-scoped credential and revert any separately approved
synthetic business activation through the audited off switch. Do not reset
the database, delete obligations or enable real customers.
