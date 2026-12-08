# S-03 progress

- Done · WO-010 issued accounts and forced change. WO-011 adds atomic lifecycle, durable Auth reconciliation, oversight and disputes.
- Done · WO-012 adds scoped setup, private Storage policies and server-effective prices, durations and buffers.
- Next · WO-013 calendar and check-in. Hosted execution awaits staging access.
- Resume · `git fetch origin sprint/S-03 && git switch sprint/S-03 && git merge --ff-only FETCH_HEAD`.
- Verify · `pnpm test:db && pnpm build && node --test tests/integration/portal-browser.test.mjs`.
