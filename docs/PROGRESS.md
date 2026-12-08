# S-03 progress

- WO-010 implements issued accounts, a one-time handover, forced password change and the singleton grant. Tests use synthetic identities.
- Next · WO-011 lifecycle, audit and reconciliation. Hosted Auth and migration access are pending.
- Resume · `git fetch origin sprint/S-03 && git switch sprint/S-03 && git merge --ff-only FETCH_HEAD`.
- Verify · `node --test tests/db/portal-accounts.test.mjs && pnpm lint && pnpm typecheck`.
