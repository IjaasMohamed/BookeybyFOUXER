# Authenticator verification

[Corrected source](https://github.com/IjaasMohamed/BookeybyFOUXER/commit/ce1b870ec9d4beced16879224e1e6f4b8466211d) · [Report](../../reports/V2-WO-06B-4.report.md) · [Role matrix](../../reports/V2-WO-06B.report.md) · [Digests](SHA256SUMS)

## Pinned Auth and Realtime services

[Executed output](service.txt) · [Disposable runner](../../../tests/integration/authenticator-service.mjs) · [Owner service pins](../../owner/V2_HOSTED_EXECUTION_PLAN.md#disposable-restore-service-versions)

Run `pnpm build && node tests/integration/authenticator-service.mjs`. The runner creates an internal Docker network, Supabase PostgreSQL, Realtime v2.177.1 and GoTrue v2.199.0 by digest. No ports are published. Loopback connections use Docker exec to reach only these containers. It uses the installed SDK and the ordinary production Next HTTP route. The bootstrap identity is disposable. The second identity comes from the portal’s issue and first-password-change path. The process calculates time-based codes in memory, waits for a new period and removes the test containers, volumes and network. The owner invites a Scheduling Staff member who changes their temporary password. A [listener](../../../tests/integration/occupancy-listener.mjs) inside Realtime receives private occupancy broadcasts through the product publisher. Each new join uses the corresponding disposable Auth session. The receipt contains only outcomes, public image digests and cumulative counts. The sibling is the same venue’s owner.

| Stage | Owner | Original staff | Verified staff | Staff after removal |
| --- | --- | --- | --- | --- |
| Password | 1 | 1 | — | — |
| Pending | 2 | 2 | — | — |
| Verified | 3 | 2 | 1 | — |
| Removed | 4 | 2 | 1 | 1 |

All earlier sockets stayed connected. The listener checked for the expected resource-only occupancy payload and optional message ID. No retired destination received another event.

## MockAuth browser and HTTP

[Executed output](browser.txt) · [Journey](../../../tests/integration/authenticator-browser.test.mjs) · [PostgreSQL](../../../tests/db/authenticator.test.mjs)

Run `BOOKEY_AUTH_CAPTURE=/tmp/authenticator-review node --test tests/integration/authenticator-browser.test.mjs` after building. The production portal and PostgreSQL are real. The loopback Auth transport controls rejection, interrupted updates, lost readback, sign-out outages and role withdrawal. Two tabs exercise replacement setup and sign-out while a successful session read is withheld. The administrator test holds both initial roster and business reads and delivers 401 after the new reads succeed. The separate service run above verifies provider behavior. Keyboard activation, input focus, reduced motion, content width and axe were checked in Chromium. All 16 focused scans passed. Screenshots mask setup material and inputs before capture. No trace or session state files are included.

| Account state | 360 × 800 light | 360 × 800 dark | 1440 × 1000 light | 1440 × 1000 dark |
| --- | --- | --- | --- | --- |
| Setup | [mobile-light](setup-mobile-light.jpg) | [mobile-dark](setup-mobile-dark.jpg) | [desktop-light](setup-desktop-light.jpg) | [desktop-dark](setup-desktop-dark.jpg) |
| Enabled | [mobile-light](enabled-mobile-light.jpg) | [mobile-dark](enabled-mobile-dark.jpg) | [desktop-light](enabled-desktop-light.jpg) | [desktop-dark](enabled-desktop-dark.jpg) |
| Sign-in challenge | [mobile-light](challenge-mobile-light.jpg) | [mobile-dark](challenge-mobile-dark.jpg) | [desktop-light](challenge-desktop-light.jpg) | [desktop-dark](challenge-desktop-dark.jpg) |
| Confirm removal | [mobile-light](removal-mobile-light.jpg) | [mobile-dark](removal-mobile-dark.jpg) | [desktop-light](removal-desktop-light.jpg) | [desktop-dark](removal-desktop-dark.jpg) |

From this directory run `sha256sum --check SHA256SUMS`. Hosted Auth, Storage and private Broadcast delivery remain outstanding.
