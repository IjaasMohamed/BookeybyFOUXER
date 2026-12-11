# Protected hosted execution plan

DRAFT · 11 December 2026. This is a concrete staging plan, not a claim that hosted checks passed. Update the reviewed SHA and forward migration suffix immediately before execution.

## Verified target and baseline

- Existing Supabase BookeyByFOUXER, project ref `kkmazdvxdeebwyltjafw`, ap-south-1, PostgreSQL 17.12.0.002, ACTIVE_HEALTHY.
- Existing Vercel `bookey` in Ijaas' projects, project `prj_4tHifrrZyvR7Mfz8IG7by6ZrUAkD`. Authentication protection is enabled except custom domains; do not attach a customer domain.
- Accepted source baseline `d460e1cb643ffe2d79140cf3d16a226223cf5549`; main CI 48773269003 passed. Later accepted slices must be incorporated before final acceptance. External PR23/24 merges subsequently moved main to a7943efe; its calendar-focus CI failure is being repaired through PR26, so it is not a new accepted deployment baseline.
- Hosted migration history has the twelve repository versions through `20261208001400_auth_hook`. All eighteen inspected application tables have RLS. There is one DEMO business/venue, one unlisted resource and one reservation; no non-DEMO business, Auth user or platform administrator.
- Initial Vercel environment inventory was empty. The executed checkpoint below added two browser-safe, branch-scoped Preview settings; server bindings remain absent and protected search still reports live inventory unavailable. Build logs use Node 24 / pnpm 11.25.0 despite the project metadata's 26.x setting.

## Execution boundaries

Use the already authorized existing project and protected preview. No new project, paid branch, provider spend, real recipient, real merchant, card charge, customer data or live-domain cutover. Do not seed/reset the hosted project, impersonate the Owner, insert Auth users directly, or use a migration administrator for runtime requests. Preserve existing records and previous evidence.

For the baseline, the forward suffix is 015 sport discovery, 016 guest verification, 017 ticket payments, 018 default-off pay-at-venue mode and 019 calendar views. Re-read the exact SQL and the live prefix immediately before applying. Run the repository's migration-aware CLI path from a trusted runner, with seeding disabled and the full fourteen-digit versions preserved. A management tool accepting only a migration name is not evidence that it will preserve the repository version; verify that behavior before substituting it. Never mark unapplied SQL as applied or hide drift.

## Binding inventory

| Binding | Source and scope |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Existing project's observed API URL; browser-safe |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Existing project's publishable key; browser-safe |
| SUPABASE_SECRET_KEY | Existing project secret, server-only; required for the Auth/Storage administration adapter |
| BOOKEY_BOOKING_DATABASE_URL | Dedicated NOINHERIT LOGIN granted only bookey_gateway; verified TLS |
| BOOKEY_PORTAL_DATABASE_URL | Separate dedicated NOINHERIT LOGIN granted only bookey_portal; verified TLS |
| BOOKEY_BOOKING_SECRET | Stable cryptographically random server-only secret of at least32bytes |
| BOOKEY_PORTAL_ORIGIN | Exact protected HTTPS origin if required by the deployed reverse-proxy setup |
| STAGING_DATABASE_URL | Migration/verification runner only; never an app/browser variable |

Optional ingress/Turnstile/provider settings remain disabled until their actual integration is configured and tested. Do not turn localhost MockAuth or MockMailbox into hosted transports. PR24 was merged externally; its adapter is unconfigured and route-boundary integration remains under review. Do not activate the email adapter without its accepted route tests, one authorized controlled inbox and a dedicated restricted key with a revocation plan.

Official Supabase guidance uses a verified direct or session-pooler connection for migrations and transaction pooling for transient serverless traffic. Obtain this project's actual host/port/role string; never invent a pooler hostname. Transaction pooling must have no named prepared statements or session-scoped advisory lock dependency. Verify TLS certificate validation and the transaction-local caller/role reset on reuse.

## Ordered verification

1. Capture read-only counts, migration prefix, constraint/function definitions, role grants, protection state, cron history and current advisor findings. Create a restorable backup through a trusted runner and verify its restore in a disposable database before changes.
2. Apply only the reviewed forward suffix. Re-read complete history, new-table RLS/grants, exclusion constraints, function search paths and advisor results. Do not weaken policies to make tests pass.
3. Configure dedicated runtime logins and branch-scoped preview bindings through private secret stores. Keep plaintext values out of GitHub, reports, screenshots and messages. Redeploy the exact accepted commit and verify its actual runtime, region and source SHA.
4. Bootstrap the singleton real administrator through the Owner's verified Supabase Auth identity. Create two explicitly synthetic, disjoint businesses using the actual application. Verify issuance, forced password change, credential reissue and old-session denial; do not fabricate Owner credentials.
5. Exercise current public discovery, guest or registered reservation where a real approved transport exists, timetable creation, check-in/completion, closure/reopen, cancellation/move, offline records, invoices and permissions. No external money movement. Keep pay-at-venue disabled for non-test tenants until the configured mode is authorized.
6. Verify private Storage image/document policy with synthetic files and own/assigned/foreign roles. Verify actual private Realtime own-topic delivery, reconnect and foreign-topic denial. Configure the reviewed Auth hook and observe an actual cron expiry run; registered configuration alone is insufficient evidence.
7. Measure data-backed route latency from the deployed region, not only static Lighthouse pages. Finish mobile/desktop acceptance and the complete product trace, with NOT RUN for any missing hosted dependency.
8. Remove only the identified temporary synthetic artifacts where deletion is safe, revoke temporary provider credentials and inspect remaining active deployments. Keep audit, reservation and ledger records according to the tested retention model. On failure, stop new writes and roll the app back to a schema-compatible build; database recovery is a separately reviewed restore/forward fix, not an automatic destructive rollback.

## Current execution limitations

The selected Windows environment is now unavailable. Before it disconnected, managed sandbox configuration prevented process startup. The available connectors have no verified path for supplying the existing Supabase secret key or bootstrap identity, and the required protected runner bindings are absent. These are access/setup gaps, not failed application tests. Complete independent code and CI work while preparing the smallest exact access request needed for the hosted step. Reuse the Owner's existing authorization; do not ask again for publishing code or ordinary reversible development.

## Executed preview configuration checkpoint · 11 December 2026

Created `staging/bookey-verified-20261211` at accepted main `d460e1cb643ffe2d79140cf3d16a226223cf5549`. Configured only NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, both Preview-only and restricted to that branch; metadata read-back verified the scopes. Deployment `dpl_BwxRpQ7VE3zWSfdPD57Le2XbnpHX` reached READY with matching Git metadata at https://bookey-9ko86czdp-ijaas-projects.vercel.app. Authenticated home/search fetches returned HTTP200; search still reports live inventory unavailable. No database, Auth, server secret or provider mutation occurred. The managed browser runtime failed before any dashboard page could be read. This checkpoint proves configuration/build/public-shell behavior only.
