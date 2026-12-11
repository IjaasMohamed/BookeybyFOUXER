# Protected hosted execution plan

DRAFT · 12 December 2026, Sri Lanka. The hosted booking rehearsal is NOT RUN. Recheck the accepted source and complete migration suffix immediately before execution.

## Verified target and baseline

- Existing Supabase BookeyByFOUXER, project ref `kkmazdvxdeebwyltjafw`, ap-south-1, PostgreSQL 17.12.0.002, ACTIVE_HEALTHY.
- Existing Vercel `bookey` in Ijaas' projects, project `prj_4tHifrrZyvR7Mfz8IG7by6ZrUAkD`. Authentication protection is enabled except custom domains; do not attach a customer domain.
- On 12 December the accepted baseline was PR27, reviewed at `dc820cfadeb9dbb3d2dc84fd5b35ded248863eef` and merged as `76d3c8e3d26c36cd31da140ffcc0b8a457a34b79`. All seven jobs passed on both revisions. This includes PR25’s guest booking repair and the actual HTTP boundary tests for the preview email adapter. [PR27](https://github.com/IjaasMohamed/BookeybyFOUXER/pull/27) · [Reviewed CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48806494736) · [Merged CI](https://github.com/IjaasMohamed/BookeybyFOUXER/actions/runs/48808499620)
- Read-only inspection on 12 December found twelve recorded versions through `20261208001400_auth_hook`, 18/18 application tables with RLS enabled, 2 validated exclusion constraints, one non-superuser writer without BYPASSRLS and one active expiry job. PostgreSQL recorded 10 successful expiry executions in the preceding ten minutes. Auth users, platform administrators and non-DEMO businesses/venues each counted zero. One DEMO business was present. Cross-venue hosted denial remains NOT RUN.
- A later Vercel inventory check found one project domain, the generated `bookey-seven.vercel.app` alias. The project reported authentication protection on all deployments except custom domains. PR28 was reviewed using its protected Git previews. The production deployment query returned an earlier source, `380a823`, so a green main workflow or PR preview does not establish a new production release.
- Initial Vercel environment inventory was empty. The executed checkpoint below added two browser-safe, branch-scoped Preview settings; server bindings remain absent and protected search still reports live inventory unavailable. Build logs use Node 24 / pnpm 11.25.0 despite the project metadata's 26.x setting.

## Execution boundaries

Use the already authorized existing project and protected preview. No new project, paid branch, provider spend, real merchant, card charge, customer data or live-domain cutover. The requested real guest-code proof uses exactly one authorized controlled inbox and the reviewed real adapter, after its private sender/key configuration and receipt-access requirements are resolved. CI never sends real mail. Do not seed/reset the hosted project, impersonate the Owner, insert Auth users directly, or use a migration administrator for runtime requests. Preserve existing records and previous evidence.

At the PR27 baseline the six pending versions are `20261208001500` sport discovery, `20261208001600` guest verification, `20261211001700` ticket payments, `20261211001800` pay-at-venue mode, `20261211001900` calendar views and `20261211002000` owner operations. On 12 December, read-only project inspection still returned the twelve versions through `20261208001400`. PR28 proposed `20261211002100`, `20261211002200` and `20261211002300`. Include each later migration only after its PR is accepted and reconcile the entire list again at rehearsal. PR28 has since been accepted as `a4a2d2f24f60010030eefd18839ded958263c23b`. All three configuration migrations are now in accepted main. The nine-version suffix is a rehearsal candidate and still requires a fresh read-back of the target and all later accepted work. Re-read the exact SQL and the live prefix immediately before applying. Run the repository's migration-aware CLI path from a trusted runner, with seeding disabled and the full fourteen-digit versions preserved. A management tool accepting only a migration name is not evidence that it will preserve the repository version; verify that behavior before substituting it. Never mark unapplied SQL as applied or hide drift.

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

Optional ingress/Turnstile/provider settings remain disabled until their actual integration is configured and tested. Do not turn localhost MockAuth or MockMailbox into hosted transports. PR27’s fixture HTTP tests exercised the actual route, enforced the restricted recipient and retained the resend cooldown after uncertain delivery. A real delivery is NOT RUN. Activation needs one authorized controlled inbox, a verified sender and a dedicated domain-restricted sending key. Record actual receipt time privately, publish only the result and elapsed duration, and confirm provider-side revocation at cleanup. [Guest preview procedure](../../docs/GUEST_EMAIL_PREVIEW.md)

Official Supabase guidance uses a verified direct or session-pooler connection for migrations and transaction pooling for transient serverless traffic. Obtain this project's actual host/port/role string; never invent a pooler hostname. Transaction pooling must have no named prepared statements or session-scoped advisory lock dependency. Verify TLS certificate validation and the transaction-local caller/role reset on reuse.

## Ordered verification

1. Capture read-only counts, migration prefix, constraint/function definitions, role grants, protection state, cron history and current advisor findings. Create a restorable backup through a trusted runner and verify its restore in a disposable database before changes.
2. Apply only the reviewed forward suffix. Re-read complete history, new-table RLS/grants, exclusion constraints, function search paths and advisor results. Do not weaken policies to make tests pass.
3. Configure dedicated runtime logins and branch-scoped preview bindings through private secret stores. Keep plaintext values out of GitHub, reports, screenshots and messages. Redeploy the exact accepted commit and verify its actual runtime, region and source SHA.
4. Bootstrap the singleton real administrator through the Owner's verified Supabase Auth identity. Create two explicitly synthetic, disjoint businesses using the actual application. Verify issuance, forced password change, credential reissue and old-session denial; do not fabricate Owner credentials.
5. Prove a real guest code is received in the authorized controlled inbox, deliberately choose a non-first available time, verify/hold/confirm pay-at-venue, reload the issued ticket and independently decode its actual QR. Check in exactly that booking at its venue and confirm scanning records no payment. Prove two disjoint synthetic venues deny foreign booking/contact/document/financial/channel access, including stale sessions. Exercise closure/reopen, cancellation/move, offline records, invoices and permissions. No external money movement. Keep pay-at-venue disabled for non-test tenants until the configured mode is authorized.
6. Verify private Storage image/document policy with synthetic files and own/assigned/foreign roles. Verify actual private Realtime own-topic delivery, reconnect and foreign-topic denial. Configure the reviewed Auth hook and observe an actual cron expiry run; registered configuration alone is insufficient evidence.
7. Measure data-backed route latency from the deployed region, not only static Lighthouse pages. Finish mobile/desktop acceptance and the complete product trace, with NOT RUN for any missing hosted dependency.
8. Remove only the identified temporary synthetic artifacts where deletion is safe, revoke temporary provider credentials and inspect remaining active deployments. Keep audit, reservation and ledger records according to the tested retention model. On failure, stop new writes and roll the app back to a schema-compatible build; database recovery is a separately reviewed restore/forward fix, not an automatic destructive rollback.

## Current execution limitations

On 12 December the original Windows checkout was stale and its shell could not resolve the source archive or npm registry hosts. An isolated shallow checkout was subsequently reconstructed at PR28 report head `a7d7c4311c170e47b63b42a2957974219334b142`. All 371 tracked blobs, directory trees and the Git commit matched the repository. `git fsck` and a clean working-tree check passed. Three no-network email adapter tests passed on this checkout. The offline cache still lacks the pinned frontend and browser packages, and some package policy metadata. The fresh local full suite is NOT RUN. GitHub Actions ran the frozen source on a provisioned runner. The required private runner/server/provider bindings and bootstrap identity are not configured. These are access/setup gaps, not failed application tests. Complete independent code and CI work while preparing the smallest exact access request needed for the hosted step. Reuse the Owner's existing authorization; do not ask again for publishing code or ordinary reversible development.

## Disposable backup and migration rehearsal · 12 December 2026

Windows PostgreSQL 18.6 ran on loopback with an isolated data directory. The 21 migration files and the synthetic seed matched their Git blob hashes at `6dab5faef627c82feff71140923d4bdc24f5d1f6`. After the first 12 versions, a 165,218-byte custom-format dump restored to a fresh database in that cluster. All 19 application and fixture Auth relation digests matched across 67 rows. The nine remaining versions then applied in order. Six fixture projections still matched, including the 11 stored price rules, 10 resources, nine venues and their tenant associations. RLS was enabled on 30 of 30 application tables after upgrade. The fixture server shut down cleanly.

A separate read-only catalog comparison used the same twelve-migration prefix and the existing hosted database. All 18 table RLS settings, 134 ordered column definitions and 36 policy definitions matched. The comparison included the roles, PostgreSQL command, permissive flag, and actual USING and WITH CHECK expressions. Effective table privileges also matched for anon, authenticated, the booking and portal roles, and the internal writer across seven privilege kinds on 18 tables (630 combinations). This verifies catalog alignment at that prefix. Actual authenticated requests between two hosted venues still require the rehearsal below.

A second disposable rehearsal used a populated booking before the three configuration migrations. A confirmed 90-minute reservation had an actual offline ledger entry for LKR 100. The 281,460-byte PostgreSQL custom dump took 437 ms. Restoring it took 834 ms, with matching row digests for 29 relations and 84 rows. After the three forward migrations, changing the venue slot length from 30 to 15 minutes and moving that reservation preserved its ID, QR payload, 90-minute duration, LKR 50 service fee and LKR 6,700 recorded balance. Replaying the original receipt operation left one LKR 100 collection entry. The PostgreSQL 18.6 loopback server then stopped. The 21 SQL blobs matched the configuration candidate `56ca192673a5ac0a9de1c92bf9eaa256a6f7edd8`.

The existing hosted project uses PostgreSQL 17. Its backup and restore, migrations, credentials, guest email, booking/check-in and two-venue rehearsal remain NOT RUN. Capturing a backup from that project and verifying its restore is still required before applying its reviewed suffix.

## Executed preview configuration checkpoint · 11 December 2026

Created `staging/bookey-verified-20261211` at accepted main `d460e1cb643ffe2d79140cf3d16a226223cf5549`. Configured only NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, both Preview-only and restricted to that branch; metadata read-back verified the scopes. Deployment `dpl_BwxRpQ7VE3zWSfdPD57Le2XbnpHX` reached READY with matching Git metadata at https://bookey-9ko86czdp-ijaas-projects.vercel.app. Authenticated home/search fetches returned HTTP200; search still reports live inventory unavailable. No database, Auth, server secret or provider mutation occurred. The managed browser runtime failed before any dashboard page could be read. This checkpoint proves configuration/build/public-shell behavior only.

## Required readiness evidence

The Owner explicitly requires owner onboarding, an actually received guest email code, booking plus same-booking QR check-in after reload, and venue isolation in this protected hosted rehearsal before ready-to-sell status. Build success, API provider acceptance, fixture mailbox reads, or a migration's existence alone do not establish these proofs. The full scope and operational requirements are in [WO10C](../sprints/V2-WO-10C.md). Public customer launch is a separate decision.
