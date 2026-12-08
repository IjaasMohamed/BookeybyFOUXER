# Verification

Run the pinned commands from [AGENTS.md](../AGENTS.md#commands) with the [documented environment](ENVIRONMENT.md). Keep the local and hosted results separate. Record skipped or inaccessible suites as **NOT RUN**.

| Check | What must fail the check |
| --- | --- |
| `pnpm lint`, `pnpm typecheck` | An ESLint warning or error, invalid generated route type, or TypeScript error. |
| `pnpm test` | Incorrect local defaults, component variant, disabled/invalid control semantics, slot label, skeleton semantics or LKR display. |
| `pnpm test:db` | A wrong row set/count, an unexpected SQL state, a missing role/permission assertion, seed drift, changed migration checksum or a table without RLS. |
| `pnpm build`, `pnpm e2e` | A production build failure, broken route, inaccessible filter/disclosure, axe violation, overflow, keyboard failure or blocked reduced-motion/no-JS discovery. |
| `pnpm perf` | A missing sample or per-metric median outside the budgets. Run after building the app. |
| `Bookey CI` | Any of the six jobs is missing, skipped, cancelled or failed. A local check cannot establish the hosted result. |

### Database coverage

The [test fixture](../tests/db/fixture.mjs) starts an isolated database with a unique non-superuser, non-inheriting login. It sets the actual `anon` or `authenticated` role and a distinct JWT subject inside a transaction. All policy assertions run through that login. A separate privileged connection applies immutable migrations and synthetic seeds, verifies RLS flags and cleans up the temporary database. For a dedicated loopback PostgreSQL service, set `BOOKEY_TEST_POSTGRES_URL` for the test process. The runner never reads the staging connection string.

The [matrix](../tests/db/policy-matrix.mjs) covers eight application tables × seven identities × SELECT/INSERT/UPDATE/DELETE, or **224 cells**. SELECT asserts the complete visible fixture set or permission-denied SQLSTATE. Mutations assert one affected row, zero affected rows or a specific SQLSTATE. Other checks cover read-only staff, foreign private venues, invalid composite keys, suspension propagation, UTC price intervals, immutable ownership, seed repeatability and exact public-directory parity. The runner also verifies each effective role and session principal, a clean migration-only database and explicit demo provenance. S-02 exercises contested and adjacent intervals, rollback and expiry with independent connections and a database-controlled clock. S-05 must add ledger posting, replay and reconciliation. Their coverage denominators start with those implementations.

### Booking verification

`pnpm test:db` also covers four private booking tables × seven identities × four SQL operations (112 cells). It checks the visible row sets or SQLSTATE, non-bypass writer enforcement, active sessions during suspension and PII-free projections. The lifecycle test executes all twelve held/confirmed/cancelled/expired × confirm/cancel/move transitions. The database clock changes only in the disposable fixture. A Mock transport tests the private Broadcast payload and authorization. Plain PostgreSQL uses MockCron to record the job definition and runs its worker against real rows. [Policy tests](../tests/db/booking-access.test.mjs) · [Lifecycle tests](../tests/db/lifecycle.test.mjs)

Run `pnpm build && pnpm test:booking-http` to start the production server against an isolated database through the gateway role. The HTTP and direct DB races each assert exactly one winner out of twelve attempts. Check rate windows, active-hold caps, credential handling, stable statuses and PII exclusion. CI runs the HTTP test against the build artifact. Vitest/V8 measures executable lines in both booking routes and the three booking modules and fails below 90%. SQL permissions use the separate role/operation denominator. Ledger coverage begins in S-05. [HTTP scenarios](../tests/integration/booking-http.test.mjs) · [Coverage configuration](../vitest.config.ts)

### Browser and performance

Playwright starts the built app on loopback. It checks 360×800 and 1440×1000 in Chromium, both themes, keyboard focus, reduced motion and no JavaScript. On discovery, Contact, About, 404 and 500, it finds the footer image by its exact accessible name, decodes the JPEG and checks the selected source and original dimensions. The support suite checks the served bytes against the Owner's original and verifies the PWA icons. Set `BOOKEY_CAPTURE_DIR=ops/evidence/S-01` to refresh the 20 full-page captures. Fonts and artwork must finish loading. Keep each failure trace and HTML report in the browser artifact.

Lighthouse CI launches its own production server and clears previous measurements. It collects three cold navigations with mobile emulation at 360×800, DPR 2, simulated 150 ms RTT, 1,638.4 Kbit/s and 4× CPU slowdown. Each metric has its own median. Performance must be ≥85, LCP <2,500 ms and CLS <0.1. The Lighthouse artifact includes each JSON/HTML report and the computed medians. These are lab measurements.
