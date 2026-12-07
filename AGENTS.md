# Bookey by FOUXER

A task beginning with `ROLE: TECH LEAD` belongs to the Tech Lead. A task beginning with `ROLE: DEVELOPER` belongs to the Developer. Without a ROLE line, local work belongs to the Tech Lead and Codex Cloud work belongs to the Developer. Before acting, read [the product brief](ops/PROJECT_BRIEF.md), [the delivery protocol](ops/PROTOCOL.md) and your file in [ops/personas](ops/personas/). Use the sprint branch named on the board.

## Commands

Read docs/OWNER_DIRECTIVE.md and docs/PROGRESS.md before any task.

Run these commands from the checkout with Node 24.22.3 and pnpm 11.25.0. Build before browser and performance checks. See [environment probes and Windows instructions](docs/ENVIRONMENT.md) and the sprint report at `ops/reports/S-01.report.md` for executed results.

| Operation | Command |
| --- | --- |
| Install in the cloud | `bash scripts/cloud-setup.sh` |
| Install from a Windows PowerShell terminal with the pinned pnpm available | `pnpm install --frozen-lockfile` |
| Development server | `pnpm dev` |
| Lint | `pnpm lint` |
| Typecheck | `pnpm typecheck` |
| Unit tests | `pnpm test` |
| Real PostgreSQL tests | `pnpm test:db` |
| Booking HTTP integration with real PostgreSQL | `pnpm build`, then `pnpm test:booking-http` |
| Browser and accessibility tests | `pnpm e2e` |
| Lighthouse mobile budgets | `pnpm perf` |
| Production build | `pnpm build` |

## Working agreement

Use conventional commits, strict TypeScript, forward-only migrations and synthetic fixtures. Keep secrets out of git, screenshots and logs. Implement each sprint through its user-facing entry points. Done requires tests written and run, green CI for the reviewed commit, updated documentation and inspectable evidence. A blocked or skipped test is recorded as NOT RUN.

## P1 review findings

Treat a double-booking path, missing or untested RLS, client-authoritative money, a committed secret, a passing-test claim without execution evidence, and an animation that prevents checkout as release-blocking P1 findings. Record the affected path or check and the change required.
