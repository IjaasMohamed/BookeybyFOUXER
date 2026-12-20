# Development environment

## WO-10A discovery checks

No new hosted binding or map credential. After the production build, run `node --test --test-concurrency=1 tests/integration/discovery-*.test.mjs` with Chromium and zbarimg on PATH. Optional BOOKEY_DISCOVERY_CAPTURE must point outside the public tree or to the ignored CI artifact directory. Run `node scripts/discovery-performance.mjs` for three mobile runs each on populated results, venue and checkout. Both commands use loopback PostgreSQL and local providers. Full Lighthouse files remain in temporary storage.


Run from the repository root on Node 24 LTS. The pinned pair is Node 24.22.3 and pnpm 11.25.0. The npm registry listed Next 16.5.0 as the highest stable 16.x release at scaffold time on 7 December 2026. The project pins Next, React 19.3.1 and direct dependencies in the manifest and resolves transitive packages in the pnpm lock.

WO-09B rechecked Node 24.22.3, pnpm 11.25.0, Docker server 29.9.2 and disposable PostgreSQL. The bundled Chromium shell was absent. Playwright launched system Chromium 156.0.8078.79 via `scripts/chromium.mjs`. Use `pnpm install --frozen-lockfile --store-dir .cache/pnpm-store` for this checkout. The default user store was unwritable. The [official 16.5.2 release](https://github.com/vercel/next.js/releases/tag/v16.5.2) was accessible through GitHub. The Next.js blog returned proxy 403. Next and eslint-config-next both resolved to 16.5.2. Turbopack built the App Router with inline CSS and explicit private route headers. The release version deployed on any host remains UNVERIFIED.

| Cloud probe | Observed result |
| --- | --- |
| Node, pnpm, Corepack | 24.22.3, 11.25.0, 0.36.0 on Debian 13 x86-64 |
| Registry and frozen install | npm registry reachable. Install with the checked-in lock and a checkout-local store exits 0. |
| Docker | Client reached the Linux daemon, server 29.9.2. Local tests use a temporary native database. |
| PostgreSQL | No system psql. The locked embedded distribution started a real PostgreSQL 17.12 server and answered a SQL version query. |
| Playwright | 1.65.2 launched system Chromium 156.0.8078.79 and read a test page. CI installs the browser revision paired with Playwright. |
| Scaffold | Dev and production servers both returned HTTP 200 on the landing route. Playwright read the page heading and title. |

### Linux cloud

Run `bash scripts/cloud-setup.sh`. An absolute path to the script also works from another directory. The script needs Node 24 and either the pinned pnpm or Corepack. It checks out no code. It installs frozen dependencies, starts Chromium and connects to a temporary PostgreSQL instance as the current non-root user. `BOOKEY_CACHE_DIR` can point at a writable shared package cache. Use `BOOKEY_CHROMIUM_PATH` to select a compatible browser, or install its Linux libraries with `pnpm exec playwright install --with-deps chromium` on a machine you administer. Browser/probe failures exit nonzero.

Two consecutive setup runs launched from outside a fresh clone installed the same lock and left `git status --porcelain` empty. Both exited 0.

The manifest, error boundaries, metadata and navigation were checked against the installed Next 16.5.0 docs and types. S-01 makes no hosted Supabase, GSAP or PayHere API calls.

### Windows PowerShell

See the booking setup below for the hosted connection and optional integrations.

1. Open the checkout with Node 24.22.3 and pnpm 11.25.0 on PATH.
2. Run `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium`.
3. Run `pnpm dev` to develop. Stop the server with Ctrl+C.
4. Run the checks in [Commands](../AGENTS.md#commands). Build before E2E and Lighthouse.

The demo works with no environment file. Future staging variables are documented in [.env.example](../.env.example). Keep their values in the hosting environment. Windows execution is NOT RUN in the Linux cloud.

### S-02 booking setup

The setup probe again launched Chromium and PostgreSQL 17.12 on Node 24.22.3 and pnpm 11.25.0. CI and local integration tests create synthetic data in a disposable database. The configured Bookey Supabase URL was present. A read-only Auth health request was denied by the cloud egress proxy (CONNECT 403). The staging database connection and publishable key were absent at verification. Hosted migrations, Auth, Realtime delivery and the pg_cron daemon are **NOT RUN**.

For an approved staging verification, use the existing Bookey project. Apply the reviewed forward migrations with the migration administrator. Supply a TLS database connection for a dedicated login with `bookey_gateway` membership in `BOOKEY_BOOKING_DATABASE_URL`, and a stable random server-only `BOOKEY_BOOKING_SECRET` of at least 32 bytes. Keep the migration administrator separate from the application login. Set the Bookey URL and publishable key to verify existing customer sessions. The synthetic fixture loader is for disposable databases.

With a trusted reverse proxy, set a separate `BOOKEY_INGRESS_SECRET` on both services. The proxy overwrites `X-Bookey-IP` with the verified peer address, `X-Bookey-Time` with Unix seconds, and `X-Bookey-Signature` with hex HMAC-SHA256 of `time:ip`. The server accepts a 60-second window. Without that key, requests share an IP bucket. An enabled Turnstile deployment needs both keys and the `bookey_hold` action; `TURNSTILE_HOSTNAME` can pin the accepted site. Inspect the named `bookey-expire-holds` cron job and private venue channel in staging. Customer-facing deployment requires Owner approval. [Configuration names](../.env.example)

### S-03 operations verification

Node 24.22.3, pnpm 11.25.0, Chromium 156.0.8078.79, disposable PostgreSQL 17.12 and Docker server 29.9.2 were available on 8 December. Build before running `node --test tests/integration/portal-browser.test.mjs`. It starts a production Next server, a restricted PostgreSQL login and loopback MockAuth. Set `BOOKEY_PORTAL_CAPTURE=ops/evidence/S-03` to regenerate scrubbed screenshots. The live Bookey health probe returned proxy CONNECT 403; hosted database and transport commands reported missing bindings. [Hosted verification](HOSTED_VERIFICATION.md)

### WO04 execution environment · 11 December 2026

Local process launch is unavailable because the managed Windows sandbox rejects an invalid `file:///workspace` configuration before executing commands. Local Node/package-manager/DB/browser checks are therefore NOT RUN for this work order; the previously reported installed tools do not establish execution. No escalation, hosted database access or repeated install attempt is used. Source is read and committed through the approved GitHub connection; GitHub Actions runs the frozen lock, production build, disposable PostgreSQL and browser suites. Bounded redacted calendar captures are also emitted with source SHA and SHA256 in CI logs for independent inspection without a local materialization requirement.

### Admin fee recovery · 12 December 2026

`node -v` and `pnpm --version` returned 24.22.3 and 11.25.0. Local Playwright launched Chromium 156.0.8078.79. The disposable database fixture used PostgreSQL 17.12. The rootless Docker daemon reported 29.9.2. The main checkout used `pnpm build`. In the temporary 024 archive pnpm attempted to create a missing store directory. Running the copied locked Next binary with `node node_modules/next/dist/bin/next build` succeeded. [Pilot verification](../ops/reports/V2-WO-06A-1-FEE-RETRY.report.md)

The local portal test initially stopped at QR decoding because `zbarimg` was missing. The package helper was unavailable and the local apt index had no candidate. I unpacked Debian’s [zbar-tools 0.23.93-8](https://deb.debian.org/debian/pool/main/z/zbar/zbar-tools_0.23.93-8_amd64.deb) into a temporary directory and added its `usr/bin` to PATH for that command only. CI installs zbar-tools in the browser job.

## WO06B-4 disposable Auth

`node -v` 24.22.3, `pnpm -v` 11.25.0, Docker server 29.9.2 and PostgreSQL 17.12. The installed `@playwright/test` launcher opened Chromium 156.0.8078.79. The standalone `playwright` import was unavailable. The Realtime container runs unprivileged. Its listener runs from source supplied to Node because a mode-0600 host copy was unreadable. Only synthetic session data travels over stdin. Use the [pinned service runner and masked browser commands](../ops/evidence/S-05-authenticator/README.md) after the production build. Direct access to the Supabase guide returned HTTP 403. Verified the [official guide source](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-mfa/totp.mdx), [official client implementation](https://github.com/supabase/supabase-js/blob/master/packages/core/auth-js/src/GoTrueClient.ts) and installed auth-js 2.120.0 types and implementation.

## WO-07A customer account

`node -v` 24.22.3 and `pnpm -v` 11.25.0. Locked dependencies were present. Docker reported server 29.9.2. The installed embedded `postgres --version` reported 17.12 and the disposable fixture ran without a system pg_config. Playwright launched Chromium 156.0.8078.79 using the repository launcher. No container or hosted service required for the new tests.

Use `unset NEXT_PUBLIC_SUPABASE_URL` in the local build shell to exclude inherited public configuration. Run `pnpm build` and the [customer commands](../ops/evidence/S-06-customer-account/README.md). MockAuth, MockCustomerMail and the guest MockMailbox use loopback and isolated synthetic data. The installed Next.js 16.5.0 docs, auth-js 2.120.0 source and official Supabase documentation sources informed the [account contract](CUSTOMER_ACCOUNT.md).

## WO-07B reviews and League

Verified installed dependencies, `node -v` 24.22.3, `pnpm -v` 11.25.0, Docker server 29.9.2 and embedded `postgres --version` 17.12. Playwright launched Chromium 156.0.8078.79. Used the installed Next.js 16.5.0 route handler documentation. The [local replay](../ops/evidence/S-06-reviews-league/README.md) clears inherited public Supabase settings before the production build. Isolated PostgreSQL, loopback MockAuth and in-memory MockCustomerMail supplied the fixtures. No hosted preflight or provider credentials required.

## WO-08A · Analytics

Verified `node -v` 24.22.3, `pnpm -v` 11.25.0, existing dependencies, Docker server 29.9.2, embedded PostgreSQL 17.12 and Playwright Chromium 156.0.8078.79 with the repository launcher. Used Poppler `pdftotext -layout` to read the downloaded PDFs. The default pnpm store differed from the checkout. Installing pinned dependencies with `--store-dir .cache/pnpm-store` reused the established local store.

Checked the installed Next.js 16.5.0 Route Handler, tracing and external package docs, PDFKit types and Supabase client source. The [replay](../ops/evidence/S-06-analytics/README.md) runs against isolated PostgreSQL and loopback MockAuth. The built app excludes inherited public Supabase URL and publishable key.

## WO-08B · Notifications

Verified Node 24.22.3, pnpm 11.25.0, existing dependencies, Docker server 29.9.2, disposable PostgreSQL 17.12 and Chromium 156.0.8078.79. Checked bundled Next.js 16.5.0 Route Handler and Image docs and the installed Auth admin createUser implementation. Production tests used loopback bindings and named mocks. No hosted preflight or provider changes. [Local replay](../ops/evidence/S-06-notifications/README.md)

## WO-08C · Production motion checks

Verified Node 24.22.3, pnpm 11.25.0, Docker server 29.9.2, disposable PostgreSQL 17.12 and Playwright Chromium 156.0.8078.79. Reviewed installed Next.js 16.5.0 and Motion 15.0.1 docs or declarations. Used the locked Lighthouse engine with loopback sessions and synthetic fixtures. No hosted preflight or credential exports. [Replay](MOTION.md#replay).

### WO-09A local rehearsal

Leave `BOOKEY_PUBLIC_ORIGIN` blank on development and preview deployments. The [index test](../tests/integration/localization-index.test.mjs) supplies a loopback origin only to its child server. Install no network fonts. The [browser harness](../tests/integration/localization-browser.test.mjs) uses loopback MockAuth, a temporary mailbox and disposable PostgreSQL. `BOOKEY_LOCALIZATION_CAPTURE` selects an optional local directory for reviewed regions.

### WO-10B local rehearsal

Rechecked Node 24.22.3, pnpm 11.25.0, Docker server 29.9.2 and Playwright Chromium 156.0.8078.79. No system pg_config. The disposable runner reported PostgreSQL 17.12. Production build uses Next.js 16.5.2. Checked installed route handler documentation and Storage client types. Put zbarimg on PATH for both discovery suites. Set BOOKEY_DISCOVERY_CAPTURE to a private scratch directory. No hosted bindings required.

### WO-10B.1 disposable invitation checks

`node -v` and `pnpm -v` returned 24.22.3 and 11.25.0. The default Playwright headless shell was missing. [The repository launcher](../scripts/chromium.mjs) opened Chromium 156.0.8078.79. With `BOOKEY_TEST_POSTGRES_URL` unset, the fixture used embedded PostgreSQL 17.12. The existing workspace copy of zbarimg 0.23.93 decoded both tickets. [Commands and results](../ops/reports/V2-WO-10B-1.report.md).
