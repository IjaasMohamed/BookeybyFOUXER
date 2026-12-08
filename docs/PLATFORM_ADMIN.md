# FOUXER portal

The Owner creates their verified Auth account in the existing Bookey dashboard. From the SQL editor, substitute its actual UUID and run the grant below. A unique index allows one platform administrator. Keep the identifier and the resulting session out of evidence.

```sql
insert into public.platform_admins(user_id) values ('<owner-auth-uuid>'::uuid);
```

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and server-only `BOOKEY_PORTAL_DATABASE_URL`. The latter must use a dedicated NOINHERIT LOGIN granted only `bookey_portal`. TLS is required off loopback. The application sets the verified caller identity inside each transaction. Sign in at `/admin` or `/business/login`.

The operator issues a temporary credential on the branded card. Closing the card or reloading discards it. Reissue rotates the password. An interrupted Auth operation appears as pending and retry reuses the reserved Auth UUID. After seven days the portal requires reissue. After changing a password, sign in again. A database failure after Auth rotation leaves the protected portal closed until reconciliation or reissue.

Enable the reviewed `public.bookey_access_token_hook` on staging before relying on provider-level expiry. The hook also prevents a pre-rotation session from refreshing into the new credential generation. [Hosted verification](HOSTED_VERIFICATION.md)
