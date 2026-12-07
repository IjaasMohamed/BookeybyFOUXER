# S-02 progress

- Done · WO-006 added half-open inventory shared by holds, bookings, walk-ins and closures.
- Verified · 260 PostgreSQL checks. Twelve independent claims committed one reservation and returned eleven overlap conflicts.
- Next · WO-007 lifecycle, policy snapshots and expiry.
- Resume · `git fetch origin sprint/S-02 && git switch sprint/S-02 && git merge --ff-only origin/sprint/S-02`.
- Verify · `pnpm test:db`; use the commands in [AGENTS.md](../AGENTS.md#commands) for the full suite.
