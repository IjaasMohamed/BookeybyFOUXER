# Development environment

Run from the repository root on Node 24 LTS. The pinned pair is Node 24.22.3 and pnpm 11.25.0. The npm registry listed Next 16.5.0 as the highest stable 16.x release at scaffold time on 7 December 2026. The project pins Next, React 19.3.1 and direct dependencies in the manifest and resolves transitive packages in the pnpm lock.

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

1. Open the checkout with Node 24.22.3 and pnpm 11.25.0 on PATH.
2. Run `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium`.
3. Run `pnpm dev` to develop. Stop the server with Ctrl+C.
4. Run the checks in [Commands](../AGENTS.md#commands). Build before E2E and Lighthouse.

The demo works with no environment file. Future staging variables are documented in [.env.example](../.env.example). Keep their values in the hosting environment. Windows execution is NOT RUN in the Linux cloud.
